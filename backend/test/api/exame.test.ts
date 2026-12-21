import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { auditoriaDe, criar, dadosCargo, dadosColaborador, limparBanco, logar, PERFIS, subirApi, type Api } from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let colaboradorId: number;
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  const cargo = await criar(api, admin.token, "/api/cargos", dadosCargo());
  colaboradorId = (await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargo.id))).id;
});
afterEach(() => api.fechar());
after(() => pool.end());

// Pede em /api/exames como ADMIN, a não ser que o teste passe outro token
const pedir = (caminho = "", opcoes: Parameters<Api["pedir"]>[1] = {}) =>
  api.pedir(`/api/exames${caminho}`, { token: admin.token, ...opcoes });
const dadosExame = (troca: object = {}) => ({
  colaboradorId, tipo: "PERIODICO", dataRealizacao: "2026-01-10", dataVencimento: "2027-01-10", ...troca,
});
const novoExame = (troca: object = {}) => criar(api, admin.token, "/api/exames", dadosExame(troca));

describe("exames: acesso", () => {
  it("todas as rotas exigem token", async () => {
    const rotas = [["GET", ""], ["GET", "/1"], ["POST", ""], ["PUT", "/1"], ["DELETE", "/1"]] as const;
    for (const [metodo, caminho] of rotas) {
      const r = await api.pedir(`/api/exames${caminho}`, { metodo });
      assert.equal(r.status, 401, `${metodo} ${caminho}`);
    }
  });

  it("só ADMIN e RH acessam, inclusive na consulta", async () => {
    const fixo = await novoExame();
    // Ordem: listar, buscar, criar, editar, excluir
    const esperado = {
      ADMIN: [200, 200, 201, 200, 200],
      RH: [200, 200, 201, 200, 200],
      FINANCEIRO: [403, 403, 403, 403, 403],
      GESTOR: [403, 403, 403, 403, 403],
      FUNCIONARIO: [403, 403, 403, 403, 403],
    };

    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const alvo = await novoExame();
      const respostas = [
        await pedir("", { token }),
        await pedir(`/${fixo.id}`, { token }),
        await pedir("", { metodo: "POST", token, corpo: dadosExame() }),
        await pedir(`/${alvo.id}`, { metodo: "PUT", token, corpo: dadosExame({ tipo: "RETORNO_TRABALHO" }) }),
        await pedir(`/${alvo.id}`, { metodo: "DELETE", token }),
      ];
      assert.deepEqual(respostas.map((r) => r.status), esperado[perfil], perfil);
    }
  });
});

describe("exames: cadastro", () => {
  it("cria, edita e exclui, com auditoria", async () => {
    const exame = await novoExame({ observacao: "  Clínica Centro  " });
    assert.deepEqual(exame, {
      id: exame.id, colaboradorId, colaboradorNome: "Ana Souza", tipo: "PERIODICO",
      dataRealizacao: "2026-01-10", dataVencimento: "2027-01-10", observacao: "Clínica Centro", status: "REALIZADO",
    });

    // Sem realização: pendente
    const editado = await pedir(`/${exame.id}`, { metodo: "PUT", corpo: { colaboradorId, tipo: "ADMISSIONAL" } });
    assert.equal(editado.status, 200);
    assert.equal(editado.corpo.data.status, "PENDENTE");
    assert.equal(editado.corpo.data.observacao, null);

    assert.equal((await pedir(`/${exame.id}`, { metodo: "DELETE" })).status, 200);
    assert.equal((await pedir(`/${exame.id}`)).status, 404);

    const registros = await auditoriaDe("Exame");
    assert.deepEqual(registros.map((r) => r.acao), ["CRIAR", "EDITAR", "EXCLUIR"]);
    assert.equal(registros[1].detalhes.anterior.tipo, "PERIODICO");
    assert.equal(registros[2].detalhes.anterior.tipo, "ADMISSIONAL");
  });

  it("recusa colaborador inexistente e datas fora da regra", async () => {
    const inexistente = await pedir("", { metodo: "POST", corpo: dadosExame({ colaboradorId: 9999 }) });
    assert.equal(inexistente.status, 400);
    assert.equal(inexistente.corpo.error, "Colaborador não encontrado.");

    const antes = await pedir("", { metodo: "POST", corpo: dadosExame({ dataVencimento: "2025-01-01" }) });
    assert.equal(antes.status, 400);
    assert.equal(antes.corpo.error, "O vencimento deve ser posterior à realização.");
  });

  it("filtra por colaborador e por status", async () => {
    const vencido = await novoExame({ dataRealizacao: "2020-01-01", dataVencimento: "2021-01-01" });
    await novoExame();

    const vencidos = (await pedir("?status=VENCIDO")).corpo.data;
    assert.deepEqual(vencidos.map((e: { id: number }) => e.id), [vencido.id]);
    assert.equal((await pedir(`?colaboradorId=${colaboradorId}`)).corpo.data.length, 2);
    assert.equal((await pedir("?colaboradorId=9999")).corpo.data.length, 0);
    assert.equal((await pedir("?status=QUALQUER")).status, 400);
  });
});
