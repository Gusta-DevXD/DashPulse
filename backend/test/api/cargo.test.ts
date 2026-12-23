import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import {
  auditoriaDe, criar, dadosCargo, dadosColaborador, ESTAGIO, limparBanco, logar, mudarStatus, PERFIS, subirApi,
  type Api,
} from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
});
afterEach(() => api.fechar());
after(() => pool.end());

// Pede em /api/cargos como ADMIN, a não ser que o teste passe outro token
const pedir = (caminho = "", opcoes: Parameters<Api["pedir"]>[1] = {}) =>
  api.pedir(`/api/cargos${caminho}`, { token: admin.token, ...opcoes });
const novoCargo = (troca: object = {}) => criar(api, admin.token, "/api/cargos", dadosCargo(troca));
const novoColaborador = (cargoId: number, troca: object = {}) =>
  criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, troca));

describe("cargos: acesso", () => {
  it("todas as rotas exigem token", async () => {
    const rotas = [["GET", ""], ["GET", "/1"], ["POST", ""], ["PUT", "/1"], ["DELETE", "/1"], ["GET", "/1/historico"]] as const;
    for (const [metodo, caminho] of rotas) {
      const r = await api.pedir(`/api/cargos${caminho}`, { metodo });
      assert.equal(r.status, 401, `${metodo} ${caminho}`);
    }
  });

  it("ADMIN e RH alteram, FINANCEIRO e GESTOR só consultam, FUNCIONARIO fica de fora", async () => {
    const fixo = await novoCargo({ nome: "Fixo" });
    // Ordem: listar, buscar, criar, editar, excluir
    const esperado = {
      ADMIN: [200, 200, 201, 200, 200],
      RH: [200, 200, 201, 200, 200],
      FINANCEIRO: [200, 200, 403, 403, 403],
      GESTOR: [200, 200, 403, 403, 403],
      FUNCIONARIO: [403, 403, 403, 403, 403],
    };

    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const alvo = await novoCargo({ nome: `Alvo ${perfil}` });
      const respostas = [
        await pedir("", { token }),
        await pedir(`/${fixo.id}`, { token }),
        await pedir("", { metodo: "POST", token, corpo: dadosCargo({ nome: `Novo ${perfil}` }) }),
        await pedir(`/${alvo.id}`, { metodo: "PUT", token, corpo: dadosCargo({ nome: `Editado ${perfil}` }) }),
        await pedir(`/${alvo.id}`, { metodo: "DELETE", token }),
      ];
      assert.deepEqual(respostas.map((r) => r.status), esperado[perfil], perfil);
    }
  });

  it("o GESTOR não recebe o salário de referência", async () => {
    const { id } = await novoCargo();
    const { token } = await logar(api, "GESTOR");

    const lista = (await pedir("", { token })).corpo.data;
    const um = (await pedir(`/${id}`, { token })).corpo.data;
    for (const cargo of [lista[0], um]) {
      assert.equal(cargo.nome, "Analista");
      assert.equal("salarioReferencia" in cargo, false);
    }
    assert.equal((await pedir(`/${id}`)).corpo.data.salarioReferencia, "3500.00");
  });
});

describe("cargos: CRUD", () => {
  it("cria, lista em ordem de nome, edita e exclui", async () => {
    const vendedor = await novoCargo({ nome: "  Vendedor " });
    assert.deepEqual(vendedor, {
      id: vendedor.id, nome: "Vendedor", descricao: null, salarioReferencia: "3500.00", cargaHorariaSemanal: 40,
    });
    await novoCargo();
    const nomes = (await pedir()).corpo.data.map((c: { nome: string }) => c.nome);
    assert.deepEqual(nomes, ["Analista", "Vendedor"]);

    const corpo = dadosCargo({ nome: "Vendas", descricao: "Atende clientes", salarioReferencia: 4200.5 });
    const editado = await pedir(`/${vendedor.id}`, { metodo: "PUT", corpo });
    assert.equal(editado.status, 200);
    assert.equal(editado.corpo.data.salarioReferencia, "4200.50");
    assert.deepEqual((await pedir(`/${vendedor.id}`)).corpo.data, editado.corpo.data);

    const excluido = await pedir(`/${vendedor.id}`, { metodo: "DELETE" });
    assert.equal(excluido.status, 200);
    assert.deepEqual(excluido.corpo, { ok: true, data: null });
    assert.equal((await pedir(`/${vendedor.id}`)).status, 404);
  });

  it("responde 400 para dados inválidos e 404 para cargo que não existe", async () => {
    const semCorpo = await pedir("", { metodo: "POST" });
    assert.equal(semCorpo.status, 400);
    assert.deepEqual(semCorpo.corpo, { ok: false, error: "Envie os dados do cargo." });
    assert.equal((await pedir("/abc")).status, 400);

    for (const opcoes of [{}, { metodo: "PUT", corpo: dadosCargo() }, { metodo: "DELETE" }]) {
      assert.equal((await pedir("/999", opcoes)).status, 404, opcoes.metodo ?? "GET");
    }
  });

  it("recusa nome repetido na criação e na edição, sem gravar nada", async () => {
    await novoCargo();
    const outro = await novoCargo({ nome: "Vendedor" });

    const criacao = await pedir("", { metodo: "POST", corpo: dadosCargo() });
    const edicao = await pedir(`/${outro.id}`, { metodo: "PUT", corpo: dadosCargo() });
    for (const r of [criacao, edicao]) {
      assert.equal(r.status, 409);
      assert.equal(r.corpo.error, "Já existe um cargo com esse nome.");
    }

    assert.equal((await pedir()).corpo.data.length, 2);
    assert.equal((await pedir(`/${outro.id}`)).corpo.data.nome, "Vendedor");
    assert.equal((await auditoriaDe("Cargo")).length, 2); // só as duas criações
  });
});

describe("cargos: regras com colaboradores", () => {
  it("não exclui cargo com colaborador, mesmo desativado", async () => {
    const cargo = await novoCargo();
    const pessoa = await novoColaborador(cargo.id);
    assert.equal((await mudarStatus(api, admin.token, pessoa.id, false)).status, 200);

    const r = await pedir(`/${cargo.id}`, { metodo: "DELETE" });
    assert.equal(r.status, 409);
    assert.equal(r.corpo.error, "Há colaboradores neste cargo.");
    assert.equal((await pedir(`/${cargo.id}`)).status, 200);
  });

  it("com estagiário ativo, a carga não passa de 30 horas e a edição é desfeita", async () => {
    const trinta = dadosCargo({ cargaHorariaSemanal: 30 });
    const cargo = await novoCargo(trinta);
    const estagiario = await novoColaborador(cargo.id, ESTAGIO);

    const corpo = { ...trinta, nome: "Outro nome", cargaHorariaSemanal: 31 };
    assert.equal((await pedir(`/${cargo.id}`, { metodo: "PUT", corpo })).status, 409);
    assert.deepEqual((await pedir(`/${cargo.id}`)).corpo.data, cargo); // nem o nome mudou
    assert.equal((await pedir(`/${cargo.id}`, { metodo: "PUT", corpo: trinta })).status, 200);

    await mudarStatus(api, admin.token, estagiario.id, false);
    assert.equal((await pedir(`/${cargo.id}`, { metodo: "PUT", corpo: dadosCargo() })).status, 200);
  });
});

describe("cargos: auditoria", () => {
  it("registra quem criou, editou e excluiu, com a linha anterior", async () => {
    const cargo = await novoCargo();
    const corpo = dadosCargo({ salarioReferencia: 4000 });
    const editado = (await pedir(`/${cargo.id}`, { metodo: "PUT", corpo })).corpo.data;
    await pedir(); // leitura não é registrada
    await pedir(`/${cargo.id}`, { metodo: "DELETE" });

    const base = { usuarioId: admin.id, entidadeId: cargo.id };
    assert.deepEqual(await auditoriaDe("Cargo"), [
      { ...base, acao: "CRIAR", detalhes: null },
      { ...base, acao: "EDITAR", detalhes: { anterior: cargo } },
      { ...base, acao: "EXCLUIR", detalhes: { anterior: editado } },
    ]);
  });
});

describe("cargos: histórico", () => {
  it("mostra o que mudou e quem mudou, sem a edição que não mudou nada", async () => {
    const cargo = await novoCargo();
    const corpo = dadosCargo({ salarioReferencia: 4000 });
    await pedir(`/${cargo.id}`, { metodo: "PUT", corpo });
    await pedir(`/${cargo.id}`, { metodo: "PUT", corpo }); // igual: não aparece

    const r = await pedir(`/${cargo.id}/historico`);
    assert.equal(r.status, 200);
    assert.deepEqual(
      r.corpo.data.map(({ quando: _, ...entrada }: { quando: string }) => entrada),
      [
        { autor: "admin@empresa.com", acao: "EDITAR", mudancas: [{ campo: "salarioReferencia", de: "3500.00", para: "4000.00" }] },
        { autor: "admin@empresa.com", acao: "CRIAR", mudancas: [] },
      ],
    );
  });

  it("só ADMIN e RH consultam, e cargo que não existe dá 404", async () => {
    const { id } = await novoCargo();
    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const esperado = perfil === "ADMIN" || perfil === "RH" ? 200 : 403;
      assert.equal((await pedir(`/${id}/historico`, { token })).status, esperado, perfil);
    }
    assert.equal((await pedir("/999/historico")).status, 404);
  });
});
