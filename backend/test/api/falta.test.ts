import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { hojeNoBrasil, somarDias } from "../../src/shared/regras/datas.js";
import { auditoriaDe, criar, dadosCargo, dadosColaborador, limparBanco, logar, PERFIS, subirApi, type Api } from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let cargoId: number;
let colaboradorId: number; // admitido em 01/03/2026
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  cargoId = (await criar(api, admin.token, "/api/cargos", dadosCargo())).id;
  colaboradorId = (await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId))).id;
});
afterEach(() => api.fechar());
after(() => pool.end());

// Pede em /api/faltas como ADMIN, a não ser que o teste passe outro token
const pedir = (caminho = "", opcoes: Parameters<Api["pedir"]>[1] = {}) =>
  api.pedir(`/api/faltas${caminho}`, { token: admin.token, ...opcoes });
const dadosFalta = (troca: object = {}) => ({
  colaboradorId, data: "2026-04-10", justificada: false, motivo: "Sem aviso", ...troca,
});
const novaFalta = (troca: object = {}) => criar(api, admin.token, "/api/faltas", dadosFalta(troca));

describe("faltas: acesso", () => {
  it("todas as rotas exigem token", async () => {
    const rotas = [["GET", ""], ["GET", "/1"], ["POST", ""], ["PUT", "/1"], ["DELETE", "/1"]] as const;
    for (const [metodo, caminho] of rotas) {
      const r = await api.pedir(`/api/faltas${caminho}`, { metodo });
      assert.equal(r.status, 401, `${metodo} ${caminho}`);
    }
  });

  it("ADMIN e RH alteram, GESTOR só consulta, FINANCEIRO e FUNCIONARIO ficam de fora", async () => {
    const fixa = await novaFalta({ data: "2026-04-01" });
    // Ordem: listar, buscar, criar, editar, excluir
    const esperado = {
      ADMIN: [200, 200, 201, 200, 200],
      RH: [200, 200, 201, 200, 200],
      GESTOR: [200, 200, 403, 403, 403],
      FINANCEIRO: [403, 403, 403, 403, 403],
      FUNCIONARIO: [403, 403, 403, 403, 403],
    };

    // Cada perfil usa dias próprios, para não esbarrar na regra da falta repetida
    for (const [i, perfil] of PERFIS.entries()) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const dia = (n: number) => `2026-05-${String(10 + i * 3 + n).padStart(2, "0")}`;
      const alvo = await novaFalta({ data: dia(0) });
      const respostas = [
        await pedir("", { token }),
        await pedir(`/${fixa.id}`, { token }),
        await pedir("", { metodo: "POST", token, corpo: dadosFalta({ data: dia(1) }) }),
        await pedir(`/${alvo.id}`, { metodo: "PUT", token, corpo: dadosFalta({ data: dia(0), justificada: true }) }),
        await pedir(`/${alvo.id}`, { metodo: "DELETE", token }),
      ];
      assert.deepEqual(respostas.map((r) => r.status), esperado[perfil], perfil);
    }
  });

  it("o GESTOR não recebe o motivo", async () => {
    const { id } = await novaFalta({ justificada: true, motivo: "Atestado médico" });
    const { token } = await logar(api, "GESTOR");

    const lista = (await pedir("", { token })).corpo.data;
    const uma = (await pedir(`/${id}`, { token })).corpo.data;
    for (const falta of [lista[0], uma]) {
      assert.equal(falta.colaboradorNome, "Ana Souza");
      assert.equal("motivo" in falta, false);
    }
    assert.equal((await pedir(`/${id}`)).corpo.data.motivo, "Atestado médico");
  });
});

describe("faltas: cadastro", () => {
  it("cria, edita e exclui, com auditoria", async () => {
    const falta = await novaFalta();
    assert.deepEqual(falta, {
      id: falta.id, colaboradorId, colaboradorNome: "Ana Souza", data: "2026-04-10", justificada: false, motivo: "Sem aviso",
    });

    const editada = await pedir(`/${falta.id}`, { metodo: "PUT", corpo: dadosFalta({ justificada: true, motivo: "" }) });
    assert.equal(editada.status, 200);
    assert.equal(editada.corpo.data.justificada, true);
    assert.equal(editada.corpo.data.motivo, null);

    assert.equal((await pedir(`/${falta.id}`, { metodo: "DELETE" })).status, 200);
    assert.equal((await pedir(`/${falta.id}`)).status, 404);

    const registros = await auditoriaDe("Falta");
    assert.deepEqual(registros.map((r) => r.acao), ["CRIAR", "EDITAR", "EXCLUIR"]);
    assert.equal(registros[1].detalhes.anterior.justificada, false);
    assert.equal(registros[2].detalhes.anterior.justificada, true);
  });

  it("recusa falta repetida no mesmo dia, mas aceita a edição da própria falta", async () => {
    const falta = await novaFalta();
    const repetida = await pedir("", { metodo: "POST", corpo: dadosFalta({ justificada: true }) });
    assert.equal(repetida.status, 409);
    assert.equal(repetida.corpo.error, "Já há uma falta registrada nesse dia.");

    await novaFalta({ data: "2026-04-11" }); // outro dia é aceito
    assert.equal((await pedir(`/${falta.id}`, { metodo: "PUT", corpo: dadosFalta({ motivo: "Outro" }) })).status, 200);
    // Mover para um dia que já tem falta também é recusado
    assert.equal((await pedir(`/${falta.id}`, { metodo: "PUT", corpo: dadosFalta({ data: "2026-04-11" }) })).status, 409);
  });

  it("recusa colaborador inexistente, data antes da admissão e data futura", async () => {
    const inexistente = await pedir("", { metodo: "POST", corpo: dadosFalta({ colaboradorId: 9999 }) });
    assert.equal(inexistente.status, 400);
    assert.equal(inexistente.corpo.error, "Colaborador não encontrado.");

    const antes = await pedir("", { metodo: "POST", corpo: dadosFalta({ data: "2026-02-27" }) });
    assert.equal(antes.status, 400);
    assert.equal(antes.corpo.error, "A falta não pode ser antes da admissão.");

    const futura = await pedir("", { metodo: "POST", corpo: dadosFalta({ data: somarDias(hojeNoBrasil(), 1) }) });
    assert.equal(futura.status, 400);
    assert.equal(futura.corpo.error, "A falta não pode ser de uma data futura.");

    const semJustificada = await pedir("", { metodo: "POST", corpo: { colaboradorId, data: "2026-04-10" } });
    assert.equal(semJustificada.status, 400);
  });

  it("não deixa a falta cair em férias ou afastamento, e nem as férias sobre uma falta", async () => {
    const ausencia = (troca: object) => ({ colaboradorId, tipo: "FERIAS", inicio: "2026-07-01", fim: "2026-07-10", ...troca });
    await criar(api, admin.token, "/api/ausencias", ausencia({}));

    const emFerias = await pedir("", { metodo: "POST", corpo: dadosFalta({ data: "2026-07-05" }) });
    assert.equal(emFerias.status, 409);
    assert.equal(emFerias.corpo.error, "Nesse dia há férias ou afastamento registrado.");
    // O dia seguinte ao fim está livre
    assert.equal((await pedir("", { metodo: "POST", corpo: dadosFalta({ data: "2026-07-11" }) })).status, 201);

    // No sentido contrário: férias sobre o dia 11 e sobre uma falta
    const sobreFalta = await api.pedir("/api/ausencias", {
      metodo: "POST", token: admin.token, corpo: ausencia({ tipo: "AFASTAMENTO", inicio: "2026-07-11", fim: "2026-07-20" }),
    });
    assert.equal(sobreFalta.status, 409);
    assert.equal(sobreFalta.corpo.error, "Há falta registrada dentro desse período.");
  });

  it("filtra por colaborador e por justificada, da data mais recente para a mais antiga", async () => {
    const abril = await novaFalta({ data: "2026-04-01" });
    const maio = await novaFalta({ data: "2026-05-04", justificada: true });
    const junho = await novaFalta({ data: "2026-06-02" });

    assert.deepEqual((await pedir("")).corpo.data.map((f: { id: number }) => f.id), [junho.id, maio.id, abril.id]);
    assert.deepEqual((await pedir("?justificada=false")).corpo.data.map((f: { id: number }) => f.id), [junho.id, abril.id]);
    assert.deepEqual((await pedir("?justificada=true")).corpo.data.map((f: { id: number }) => f.id), [maio.id]);
    assert.equal((await pedir(`?colaboradorId=${colaboradorId}`)).corpo.data.length, 3);
    assert.equal((await pedir("?colaboradorId=9999")).corpo.data.length, 0);
    assert.equal((await pedir("?justificada=talvez")).status, 400);
  });

  it("as faltas injustificadas lançadas pela API reduzem as férias nas pendências", async () => {
    const hoje = hojeNoBrasil();
    const admissao = somarDias(hoje, -400);
    const ana = await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, {
      nome: "Bia Lima", cpf: "11144477735", dataAdmissao: admissao,
    }));
    const ferias = async () =>
      (await api.pedir("/api/pendencias?dias=365", { token: admin.token })).corpo.data
        .find((p: { tipo: string; colaboradorId: number }) => p.tipo === "FERIAS" && p.colaboradorId === ana.id)?.descricao;

    assert.equal(await ferias(), "Começar 30 dias de férias");
    for (let i = 1; i <= 6; i++) await novaFalta({ colaboradorId: ana.id, data: somarDias(admissao, 10 + i), justificada: true });
    assert.equal(await ferias(), "Começar 30 dias de férias"); // justificadas não reduzem
    for (let i = 1; i <= 6; i++) await novaFalta({ colaboradorId: ana.id, data: somarDias(admissao, 30 + i) });
    assert.equal(await ferias(), "Começar 24 dias de férias");
  });
});
