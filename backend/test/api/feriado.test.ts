import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { auditoriaDe, criar, limparBanco, logar, PERFIS, subirApi, type Api } from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
});
afterEach(() => api.fechar());
after(() => pool.end());

// Pede em /api/feriados como ADMIN, a não ser que o teste passe outro token
const pedir = (caminho = "", opcoes: Parameters<Api["pedir"]>[1] = {}) =>
  api.pedir(`/api/feriados${caminho}`, { token: admin.token, ...opcoes });
const dadosFeriado = (troca: object = {}) => ({ data: "2026-11-02", nome: "Finados", ...troca });
const novoFeriado = (troca: object = {}) => criar(api, admin.token, "/api/feriados", dadosFeriado(troca));

describe("feriados: acesso", () => {
  it("todas as rotas exigem token", async () => {
    const rotas = [["GET", ""], ["GET", "/1"], ["POST", ""], ["PUT", "/1"], ["DELETE", "/1"]] as const;
    for (const [metodo, caminho] of rotas) {
      const r = await api.pedir(`/api/feriados${caminho}`, { metodo });
      assert.equal(r.status, 401, `${metodo} ${caminho}`);
    }
  });

  it("ADMIN e RH alteram, GESTOR só consulta, FINANCEIRO e FUNCIONARIO ficam de fora", async () => {
    const fixo = await novoFeriado({ data: "2026-01-01", nome: "Confraternização" });
    // Ordem: listar, buscar, criar, editar, excluir
    const esperado = {
      ADMIN: [200, 200, 201, 200, 200],
      RH: [200, 200, 201, 200, 200],
      GESTOR: [200, 200, 403, 403, 403],
      FINANCEIRO: [403, 403, 403, 403, 403],
      FUNCIONARIO: [403, 403, 403, 403, 403],
    };

    // Cada perfil usa dias próprios, para não esbarrar na data repetida
    for (const [i, perfil] of PERFIS.entries()) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const dia = (n: number) => `2026-05-${String(10 + i * 3 + n).padStart(2, "0")}`;
      const alvo = await novoFeriado({ data: dia(0) });
      const respostas = [
        await pedir("", { token }),
        await pedir(`/${fixo.id}`, { token }),
        await pedir("", { metodo: "POST", token, corpo: dadosFeriado({ data: dia(1) }) }),
        await pedir(`/${alvo.id}`, { metodo: "PUT", token, corpo: dadosFeriado({ data: dia(0), nome: "Outro nome" }) }),
        await pedir(`/${alvo.id}`, { metodo: "DELETE", token }),
      ];
      assert.deepEqual(respostas.map((r) => r.status), esperado[perfil], perfil);
    }
  });
});

describe("feriados: CRUD", () => {
  it("cria, busca, edita e exclui", async () => {
    const criado = await novoFeriado();
    assert.deepEqual(criado, { id: criado.id, data: "2026-11-02", nome: "Finados" });
    assert.deepEqual((await pedir(`/${criado.id}`)).corpo.data, criado);

    const editado = await pedir(`/${criado.id}`, { metodo: "PUT", corpo: dadosFeriado({ nome: "Dia de Finados" }) });
    assert.equal(editado.corpo.data.nome, "Dia de Finados");

    assert.equal((await pedir(`/${criado.id}`, { metodo: "DELETE" })).status, 200);
    assert.equal((await pedir(`/${criado.id}`)).status, 404);
  });

  it("lista em ordem de data e filtra por ano", async () => {
    await novoFeriado({ data: "2026-11-02" });
    await novoFeriado({ data: "2026-01-01", nome: "Confraternização" });
    await novoFeriado({ data: "2027-01-01", nome: "Confraternização" });

    const todos = (await pedir()).corpo.data.map((f: { data: string }) => f.data);
    assert.deepEqual(todos, ["2026-01-01", "2026-11-02", "2027-01-01"]);
    const de2026 = (await pedir("?ano=2026")).corpo.data.map((f: { data: string }) => f.data);
    assert.deepEqual(de2026, ["2026-01-01", "2026-11-02"]);
    assert.equal((await pedir("?ano=abc")).status, 400);
  });

  it("não aceita duas vezes a mesma data, nem editando", async () => {
    const primeiro = await novoFeriado();
    const segundo = await novoFeriado({ data: "2026-11-15", nome: "Proclamação da República" });

    const repetido = await pedir("", { metodo: "POST", corpo: dadosFeriado({ nome: "Outro" }) });
    assert.equal(repetido.status, 409);
    assert.equal(repetido.corpo.error, "Já existe um feriado nessa data.");

    const editando = await pedir(`/${segundo.id}`, { metodo: "PUT", corpo: dadosFeriado() });
    assert.equal(editando.status, 409);
    // Salvar com a própria data é permitido
    assert.equal((await pedir(`/${primeiro.id}`, { metodo: "PUT", corpo: dadosFeriado({ nome: "Finados 2" }) })).status, 200);
  });

  it("recusa dados inválidos e id inexistente", async () => {
    for (const ruim of [{}, dadosFeriado({ nome: "" }), dadosFeriado({ data: "2026-13-01" }), dadosFeriado({ data: "02/11/2026" })]) {
      assert.equal((await pedir("", { metodo: "POST", corpo: ruim })).status, 400);
    }
    assert.equal((await pedir("/999", { metodo: "PUT", corpo: dadosFeriado() })).status, 404);
    assert.equal((await pedir("/999", { metodo: "DELETE" })).status, 404);
  });
});

describe("feriados: auditoria (RF05)", () => {
  it("registra quem criou, editou e excluiu, com a linha anterior", async () => {
    const { id } = await novoFeriado();
    await pedir(`/${id}`, { metodo: "PUT", corpo: dadosFeriado({ nome: "Dia de Finados" }) });
    await pedir(`/${id}`, { metodo: "DELETE" });

    const log = await auditoriaDe("Feriado");
    assert.deepEqual(log.map((l) => l.acao), ["CRIAR", "EDITAR", "EXCLUIR"]);
    assert.ok(log.every((l) => l.usuarioId === admin.id && l.entidadeId === id));
    assert.deepEqual(log[1].detalhes, { anterior: { id, data: "2026-11-02", nome: "Finados" } });
    assert.deepEqual(log[2].detalhes, { anterior: { id, data: "2026-11-02", nome: "Dia de Finados" } });
  });
});
