import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { hojeNoBrasil, somarDias } from "../../src/shared/regras/datas.js";
import { criar, dadosCargo, dadosColaborador, limparBanco, logar, mudarStatus, PERFIS, subirApi, type Api } from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let cargoId: number;
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  cargoId = (await criar(api, admin.token, "/api/cargos", dadosCargo())).id;
});
afterEach(() => api.fechar());
after(() => pool.end());

const pedir = (consulta = "", token = admin.token) => api.pedir(`/api/pendencias${consulta}`, { token });
// Datas relativas a hoje, para o teste não envelhecer
const hoje = hojeNoBrasil();

describe("pendências", () => {
  it("exige token; FUNCIONARIO fica de fora", async () => {
    assert.equal((await api.pedir("/api/pendencias")).status, 401);
    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      assert.equal((await pedir("", token)).status, perfil === "FUNCIONARIO" ? 403 : 200, perfil);
    }
  });

  it("valida o prazo", async () => {
    for (const dias of ["0", "366", "abc", "1.5"]) assert.equal((await pedir(`?dias=${dias}`)).status, 400, dias);
  });

  it("junta experiência, exame e estágio; ignora inativos", async () => {
    // Admitida há 10 dias: a experiência de 45 dias termina daqui a 34
    const ana = await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, { dataAdmissao: somarDias(hoje, -10) }));
    await criar(api, admin.token, "/api/exames", {
      colaboradorId: ana.id, tipo: "ADMISSIONAL", dataRealizacao: somarDias(hoje, -10), dataVencimento: somarDias(hoje, 5),
    });
    const cargoEstagio = await criar(api, admin.token, "/api/cargos", dadosCargo({ nome: "Estagiário", cargaHorariaSemanal: 30 }));
    await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoEstagio.id, {
      nome: "Bia Lima", cpf: "11144477735", dataAdmissao: somarDias(hoje, -400), tipoContrato: "ESTAGIO", dataFim: somarDias(hoje, 20),
    }));
    const inativo = await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, {
      nome: "Caio", cpf: "39053344705", dataAdmissao: somarDias(hoje, -5),
    }));
    assert.equal((await mudarStatus(api, admin.token, inativo.id, false)).status, 200);

    const r = await pedir();
    assert.equal(r.status, 200);
    assert.deepEqual(
      r.corpo.data.map((p: { colaboradorNome: string; tipo: string; dias: number }) => [p.colaboradorNome, p.tipo, p.dias]),
      [["Ana Souza", "EXAME", 5], ["Bia Lima", "ESTAGIO", 20], ["Ana Souza", "EXPERIENCIA", 34]],
    );
    // Com 10 dias, só o exame
    assert.equal((await pedir("?dias=10")).corpo.data.length, 1);

    // FINANCEIRO e GESTOR não recebem os exames (dado de saúde); o RH recebe
    for (const perfil of ["FINANCEIRO", "GESTOR", "RH"] as const) {
      const { token } = await logar(api, perfil);
      const tipos = (await pedir("", token)).corpo.data.map((p: { tipo: string }) => p.tipo);
      assert.deepEqual(tipos, perfil === "RH" ? ["EXAME", "ESTAGIO", "EXPERIENCIA"] : ["ESTAGIO", "EXPERIENCIA"], perfil);
    }
  });

  it("faltas injustificadas reduzem as férias; as justificadas não", async () => {
    // Admitida há 13 meses: o primeiro aquisitivo acabou e o prazo ainda está aberto
    const admissao = somarDias(hoje, -400);
    const ana = await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, { dataAdmissao: admissao }));
    const falta = (dias: number, justificada: boolean) =>
      pool.query(`INSERT INTO "Falta" ("colaboradorId", data, justificada) VALUES ($1, $2::timestamp AT TIME ZONE 'UTC', $3)`, [ana.id, somarDias(admissao, dias), justificada]);
    const descricao = async () =>
      (await pedir("?dias=365")).corpo.data.find((p: { tipo: string }) => p.tipo === "FERIAS")?.descricao;

    assert.equal(await descricao(), "Começar 30 dias de férias");
    for (let i = 1; i <= 6; i++) await falta(i, true); // justificadas: nada muda
    assert.equal(await descricao(), "Começar 30 dias de férias");
    for (let i = 10; i <= 15; i++) await falta(i, false); // 6 injustificadas
    assert.equal(await descricao(), "Começar 24 dias de férias");
  });
});
