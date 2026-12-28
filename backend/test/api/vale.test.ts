import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { auditoriaDe, criar, dadosCargo, dadosColaborador, limparBanco, logar, PERFIS, subirApi, type Api } from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let colaboradorId: number; // admitido em 01/03/2026
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  const cargo = await criar(api, admin.token, "/api/cargos", dadosCargo());
  colaboradorId = (await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargo.id))).id;
});
afterEach(() => api.fechar());
after(() => pool.end());

// Pede como ADMIN, a não ser que o teste passe outro token
const pedir = (caminho: string, opcoes: Parameters<Api["pedir"]>[1] = {}) =>
  api.pedir(`/api${caminho}`, { token: admin.token, ...opcoes });
const dadosTipo = (troca: object = {}) => ({
  nome: "Transporte", base: "DIARIO", valorPadrao: 11, descontaFaltas: true, ativo: true, ...troca,
});
const novoTipo = (troca: object = {}) => criar(api, admin.token, "/api/tipos-vale", dadosTipo(troca));
const dadosVale = (tipoId: number, troca: object = {}) => ({
  colaboradorId, tipoId, valor: 11, inicio: "2026-04-01", fim: null, ...troca,
});
const novoVale = (tipoId: number, troca: object = {}) => criar(api, admin.token, "/api/vales", dadosVale(tipoId, troca));

// O fechamento ainda não tem rota: grava direto um mês fechado com o vale
async function fecharMes(valeId: number) {
  const { rows } = await pool.query(
    `INSERT INTO "FechamentoVale" (mes, "faltasDe", "faltasAte", "fechadoPorId")
     VALUES ('2026-05', '2026-04-01Z', '2026-04-27Z', $1) RETURNING id`, [admin.id]);
  await pool.query(
    `INSERT INTO "ItemVale" ("fechamentoId", "valeId", "colaboradorId", "tipoNome", base, valor, dias, ajuste, total)
     VALUES ($1, $2, $3, 'Transporte', 'DIARIO', 11, 20, 0, 220)`, [rows[0].id, valeId, colaboradorId]);
}

describe("vales: os próprios", () => {
  it("ninguém cria, edita ou exclui o próprio vale", async () => {
    const tipo = await novoTipo();
    const vale = await novoVale(tipo.id);
    for (const perfil of ["ADMIN", "RH", "FINANCEIRO"] as const) {
      const { id, token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      await pool.query(`UPDATE "Colaborador" SET "usuarioId" = $1 WHERE id = $2`, [id, colaboradorId]);
      const respostas = [
        await pedir("/vales", { metodo: "POST", token, corpo: dadosVale(tipo.id) }),
        await pedir(`/vales/${vale.id}`, { metodo: "PUT", token, corpo: { valor: 50, inicio: "2026-04-01", fim: null } }),
        await pedir(`/vales/${vale.id}`, { metodo: "DELETE", token }),
      ];
      for (const r of respostas) {
        assert.deepEqual([r.status, r.corpo.error], [409, "Você não pode alterar os seus próprios vales: peça a outra pessoa autorizada."], perfil);
      }
    }
    // Outra pessoa autorizada continua podendo
    assert.equal((await pedir(`/vales/${vale.id}`, { metodo: "DELETE" })).status, 200);
  });
});

describe("vales: acesso", () => {
  it("todas as rotas exigem token e só ADMIN, RH e FINANCEIRO entram", async () => {
    const tipo = await novoTipo();
    const vale = await novoVale(tipo.id);
    const rotas = [
      ["GET", "/tipos-vale"], ["GET", `/tipos-vale/${tipo.id}`], ["POST", "/tipos-vale"], ["PUT", `/tipos-vale/${tipo.id}`],
      ["DELETE", "/tipos-vale/9999"], ["GET", `/vales?colaboradorId=${colaboradorId}`], ["POST", "/vales"],
      ["PUT", `/vales/${vale.id}`], ["DELETE", "/vales/9999"],
    ] as const;

    for (const [metodo, caminho] of rotas) {
      assert.equal((await api.pedir(`/api${caminho}`, { metodo })).status, 401, `${metodo} ${caminho}`);
    }
    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const dentro = ["ADMIN", "RH", "FINANCEIRO"].includes(perfil);
      for (const [metodo, caminho] of rotas) {
        const { status } = await pedir(caminho, { metodo, token });
        // Sem corpo, quem pode alterar recebe 400; o 9999 dá 404
        const esperado = !dentro ? 403 : metodo === "GET" ? 200 : metodo === "DELETE" ? 404 : 400;
        assert.equal(status, esperado, `${perfil} ${metodo} ${caminho}`);
      }
    }
  });
});

describe("tipos de vale", () => {
  it("cria, edita e exclui, com auditoria", async () => {
    const tipo = await novoTipo();
    assert.deepEqual(tipo, { id: tipo.id, ...dadosTipo(), valorPadrao: "11.00" });
    const editado = await pedir(`/tipos-vale/${tipo.id}`, { metodo: "PUT", corpo: dadosTipo({ valorPadrao: 12.5, base: "MENSAL", ativo: false }) });
    assert.deepEqual([editado.status, editado.corpo.data.valorPadrao, editado.corpo.data.ativo], [200, "12.50", false]);
    assert.equal((await pedir(`/tipos-vale/${tipo.id}`, { metodo: "DELETE" })).status, 200);
    assert.equal((await pedir(`/tipos-vale/${tipo.id}`)).status, 404);

    const registros = await auditoriaDe("TipoVale");
    assert.deepEqual(registros.map((r) => r.acao), ["CRIAR", "EDITAR", "EXCLUIR"]);
    assert.equal(registros[1].detalhes.anterior.valorPadrao, "11.00");
  });

  it("recusa nome repetido e dados inválidos", async () => {
    await novoTipo();
    assert.equal((await pedir("/tipos-vale", { metodo: "POST", corpo: dadosTipo() })).status, 409);
    for (const troca of [{ nome: " " }, { base: "SEMANAL" }, { valorPadrao: 0 }, { valorPadrao: 1.005 }, { valorPadrao: 100000 }, { ativo: undefined }]) {
      const r = await pedir("/tipos-vale", { metodo: "POST", corpo: dadosTipo({ nome: "Outro", ...troca }) });
      assert.equal(r.status, 400, JSON.stringify(troca));
    }
  });

  it("em uso, não é excluído nem troca a base, mas o resto muda", async () => {
    const tipo = await novoTipo();
    await novoVale(tipo.id);
    assert.equal((await pedir(`/tipos-vale/${tipo.id}`, { metodo: "DELETE" })).status, 409);
    assert.equal((await pedir(`/tipos-vale/${tipo.id}`, { metodo: "PUT", corpo: dadosTipo({ base: "MENSAL" }) })).status, 409);
    assert.equal((await pedir(`/tipos-vale/${tipo.id}`, { metodo: "PUT", corpo: dadosTipo({ nome: "VT", ativo: false }) })).status, 200);
  });
});

describe("vales do colaborador", () => {
  it("cria, edita, lista e exclui, com auditoria", async () => {
    const tipo = await novoTipo();
    const vale = await novoVale(tipo.id);
    assert.deepEqual(vale, {
      id: vale.id, colaboradorId, tipoId: tipo.id, tipoNome: "Transporte", base: "DIARIO",
      valor: "11.00", inicio: "2026-04-01", fim: null, fechado: false,
    });
    const editado = await pedir(`/vales/${vale.id}`, { metodo: "PUT", corpo: { valor: 12, inicio: "2026-04-02", fim: "2026-04-30" } });
    assert.deepEqual([editado.corpo.data.valor, editado.corpo.data.inicio, editado.corpo.data.fim], ["12.00", "2026-04-02", "2026-04-30"]);
    assert.deepEqual((await pedir(`/vales?colaboradorId=${colaboradorId}`)).corpo.data, [editado.corpo.data]);
    assert.equal((await pedir("/vales")).status, 400);

    assert.equal((await pedir(`/vales/${vale.id}`, { metodo: "DELETE" })).status, 200);
    const registros = await auditoriaDe("ValeColaborador");
    assert.deepEqual(registros.map((r) => r.acao), ["CRIAR", "EDITAR", "EXCLUIR"]);
    assert.equal(registros[1].detalhes.anterior.valor, "11.00");
  });

  it("não sobrepõe o mesmo tipo, mas aceita emendar e outro tipo", async () => {
    const tipo = await novoTipo();
    const primeiro = await novoVale(tipo.id, { fim: "2026-06-30" });
    const criarVale = async (troca: object, tipoId = tipo.id) =>
      (await pedir("/vales", { metodo: "POST", corpo: dadosVale(tipoId, troca) })).status;

    assert.equal(await criarVale({ inicio: "2026-06-30" }), 409); // o fim é o último dia
    assert.equal(await criarVale({ inicio: "2026-03-01" }), 409); // sem fim, passa por cima
    assert.equal(await criarVale({ inicio: "2026-07-01" }), 201);
    assert.equal(await criarVale({}, (await novoTipo({ nome: "Refeição" })).id), 201);
    // Tirar o fim do primeiro faria os dois se cruzarem; editar a si mesmo é aceito
    const editar = async (fim: string | null) =>
      (await pedir(`/vales/${primeiro.id}`, { metodo: "PUT", corpo: { valor: 11, inicio: "2026-04-01", fim } })).status;
    assert.equal(await editar(null), 409);
    assert.equal(await editar("2026-06-15"), 200);
  });

  it("duas criações ao mesmo tempo: só uma entra", async () => {
    const tipo = await novoTipo();
    const corpo = dadosVale(tipo.id);
    const r = await Promise.all([1, 2, 3].map(() => pedir("/vales", { metodo: "POST", corpo })));
    assert.deepEqual(r.map((x) => x.status).sort(), [201, 409, 409]);
  });

  it("recusa pessoa ou tipo inexistente, tipo inativo, antes da admissão e datas trocadas", async () => {
    const tipo = await novoTipo();
    const inativo = await novoTipo({ nome: "Antigo", ativo: false });
    const casos: [object, number][] = [
      [{ colaboradorId: 9999 }, 400], [{ tipoId: 9999 }, 400], [{ tipoId: inativo.id }, 409],
      [{ inicio: "2026-02-28" }, 400], [{ fim: "2026-03-31" }, 400], [{ valor: -1 }, 400],
    ];
    for (const [troca, status] of casos) {
      const r = await pedir("/vales", { metodo: "POST", corpo: dadosVale(tipo.id, troca) });
      assert.equal(r.status, status, JSON.stringify(troca));
    }
  });

  it("de um mês fechado, só a data de fim muda, mesmo com o tipo desativado", async () => {
    const tipo = await novoTipo();
    const vale = await novoVale(tipo.id);
    await fecharMes(vale.id);
    await pedir(`/tipos-vale/${tipo.id}`, { metodo: "PUT", corpo: dadosTipo({ ativo: false }) });

    const editar = async (troca: object) =>
      (await pedir(`/vales/${vale.id}`, { metodo: "PUT", corpo: { valor: 11, inicio: "2026-04-01", fim: null, ...troca } })).status;
    assert.equal(await editar({ valor: 12 }), 409);
    assert.equal(await editar({ inicio: "2026-04-02" }), 409);
    assert.equal(await editar({ fim: "2026-05-31" }), 200);
    assert.equal((await pedir(`/vales/${vale.id}`, { metodo: "DELETE" })).status, 409);
    assert.equal((await pedir(`/vales?colaboradorId=${colaboradorId}`)).corpo.data[0].fechado, true);
  });
});
