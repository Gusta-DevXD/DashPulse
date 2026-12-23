import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { hojeNoBrasil, somarDias } from "../../src/shared/regras/datas.js";
import { criar, dadosCargo, dadosColaborador, limparBanco, logar, PERFIS, subirApi, type Api } from "./ajuda.js";

// Datas relativas a hoje, para o teste não envelhecer
const HOJE = hojeNoBrasil();
const MES = HOJE.slice(0, 7);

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

const ligar = (colaboradorId: number, usuarioId: number) =>
  pool.query(`UPDATE "Colaborador" SET "usuarioId" = $2 WHERE id = $1`, [colaboradorId, usuarioId]);
const colaborador = async (troca: object = {}) =>
  (await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, { dataAdmissao: somarDias(HOJE, -400), ...troca }))).id as number;
const pedir = (caminho: string, token: string) => api.pedir(`/api/meu${caminho}`, { token });

describe("meus dados", () => {
  it("exige token; todo perfil consulta; sem colaborador ligado é 404", async () => {
    for (const caminho of ["/dados", "/pendencias"]) assert.equal((await api.pedir(`/api/meu${caminho}`)).status, 401);
    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      for (const caminho of ["/dados", "/pendencias"]) {
        const r = await pedir(caminho, token);
        assert.equal(r.status, 404, `${perfil} ${caminho}`);
        assert.equal(r.corpo.error, "Seu usuário não está ligado a um colaborador.");
      }
    }
  });

  it("entrega só o que é da própria pessoa, mesmo que a URL peça outro", async () => {
    const funcionario = await logar(api, "FUNCIONARIO");
    const ana = await colaborador();
    const bia = await colaborador({ nome: "Bia Lima", cpf: "11144477735", salario: 9000 });
    await ligar(ana, funcionario.id);

    // Cada uma tem férias, falta, exame e um vale num mês fechado
    for (const [id, dias] of [[ana, 1], [bia, 2]] as const) {
      await criar(api, admin.token, "/api/ausencias", { colaboradorId: id, tipo: "FERIAS", inicio: somarDias(HOJE, -20), fim: somarDias(HOJE, -20 + dias) });
      await criar(api, admin.token, "/api/faltas", { colaboradorId: id, data: somarDias(HOJE, -dias), justificada: true, motivo: `Motivo ${dias}` });
      await criar(api, admin.token, "/api/exames", { colaboradorId: id, tipo: "ADMISSIONAL", dataRealizacao: somarDias(HOJE, -10), dataVencimento: somarDias(HOJE, dias + 3) });
    }
    const tipoId = (await criar(api, admin.token, "/api/tipos-vale", { nome: "Alimentação", base: "MENSAL", valorPadrao: 100, descontaFaltas: false, ativo: true })).id;
    for (const id of [ana, bia]) {
      await criar(api, admin.token, "/api/vales", { colaboradorId: id, tipoId, valor: id === ana ? 100 : 200, inicio: somarDias(HOJE, -300), fim: null });
    }

    // Antes de fechar o mês, nenhum vale aparece
    assert.deepEqual((await pedir("/dados", funcionario.token)).corpo.data.vales, []);
    const previa = (await api.pedir(`/api/fechamentos-vale?mes=${MES}`, { token: admin.token })).corpo.data;
    await criar(api, admin.token, "/api/fechamentos-vale", {
      mes: MES, itens: previa.itens.map((i: { valeId: number; total: string }) => ({ valeId: i.valeId, total: Number(i.total) })),
    });

    const r = await pedir(`/dados?colaboradorId=${bia}`, funcionario.token);
    assert.equal(r.status, 200);
    const { cadastro, ferias, faltas, vales } = r.corpo.data;
    assert.deepEqual(
      [cadastro.nome, cadastro.cargo, cadastro.tipoContrato, cadastro.salario],
      ["Ana Souza", "Analista", "CLT", "3000.00"],
    );
    assert.equal(cadastro.cpf, undefined);
    assert.deepEqual(ferias.historico, [{ inicio: somarDias(HOJE, -20), fim: somarDias(HOJE, -19), dias: 2 }]);
    assert.deepEqual(ferias.periodos.map((p: { diasRestantes: number }) => p.diasRestantes), [28, 30]);
    assert.deepEqual(faltas, [{ data: somarDias(HOJE, -1), justificada: true, motivo: "Motivo 1" }]);
    assert.deepEqual(vales, [{ mes: MES, tipoNome: "Alimentação", total: "100.00", pagoEm: null }]);

    const pendencias = (await pedir(`/pendencias?dias=30&colaboradorId=${bia}`, funcionario.token)).corpo.data;
    assert.deepEqual(
      pendencias.map((p: { colaboradorId: number; tipo: string; dias: number }) => [p.colaboradorId, p.tipo, p.dias]),
      [[ana, "EXAME", 4]],
    );
  });

  it("valida o prazo das pendências", async () => {
    assert.equal((await pedir("/pendencias?dias=abc", admin.token)).status, 400);
  });
});
