import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import {
  auditoriaDe, criar, criarUsuario, dadosCargo, dadosColaborador, limparBanco, logar, PERFIS, subirApi, type Api,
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

// Pede em /api/eventos como ADMIN, a não ser que o teste passe outro token
const pedir = (caminho = "", opcoes: Parameters<Api["pedir"]>[1] = {}) =>
  api.pedir(`/api/eventos${caminho}`, { token: admin.token, ...opcoes });
const dadosEvento = (troca: object = {}) => ({
  titulo: "Planejamento", data: "2026-12-15", horaInicio: "09:00", horaFim: "10:30",
  local: "Sala 1", descricao: null, participantes: [admin.id], ...troca,
});
const novoEvento = (troca: object = {}, token = admin.token) => criar(api, token, "/api/eventos", dadosEvento(troca));

describe("reuniões: acesso", () => {
  it("todas as rotas exigem token", async () => {
    const rotas = [["GET", ""], ["GET", "/convidaveis"], ["GET", "/1"], ["POST", ""], ["PUT", "/1"], ["DELETE", "/1"]] as const;
    for (const [metodo, caminho] of rotas) {
      const r = await api.pedir(`/api/eventos${caminho}`, { metodo });
      assert.equal(r.status, 401, `${metodo} ${caminho}`);
    }
  });

  it("ADMIN, RH e GESTOR usam todas as rotas; FINANCEIRO e FUNCIONARIO ficam de fora", async () => {
    const fixo = await novoEvento();
    const tudo = [200, 200, 200, 201, 200, 200];
    const nada = [403, 403, 403, 403, 403, 403];
    // Ordem: listar, convidáveis, buscar, criar, editar, excluir
    const esperado = { ADMIN: tudo, RH: tudo, GESTOR: tudo, FINANCEIRO: nada, FUNCIONARIO: nada };

    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      // Quem marca reuniões altera uma criada por ele mesmo; para os outros, uma do ADMIN
      const marca = perfil === "ADMIN" || perfil === "RH" || perfil === "GESTOR";
      const alvo = await novoEvento({}, marca ? token : admin.token);
      const respostas = [
        await pedir("?mes=2026-12", { token }),
        await pedir("/convidaveis", { token }),
        await pedir(`/${fixo.id}`, { token }),
        await pedir("", { metodo: "POST", token, corpo: dadosEvento() }),
        await pedir(`/${alvo.id}`, { metodo: "PUT", token, corpo: dadosEvento({ titulo: "Outro" }) }),
        await pedir(`/${alvo.id}`, { metodo: "DELETE", token }),
      ];
      assert.deepEqual(respostas.map((r) => r.status), esperado[perfil], perfil);
    }
  });

  it("o GESTOR não altera a reunião de outro, mas altera a sua; o RH altera qualquer uma", async () => {
    const { token: rh } = await logar(api, "RH");
    const { token: gestor } = await logar(api, "GESTOR");
    const doRh = await novoEvento({}, rh);
    const doGestor = await novoEvento({}, gestor);
    const editar = (id: number, token: string) => pedir(`/${id}`, { metodo: "PUT", token, corpo: dadosEvento({ titulo: "Mudou" }) });

    const negada = await editar(doRh.id, gestor);
    assert.equal(negada.status, 403);
    assert.equal(negada.corpo.error, "Só quem marcou a reunião, o ADMIN ou o RH podem alterá-la.");
    assert.equal((await pedir(`/${doRh.id}`, { metodo: "DELETE", token: gestor })).status, 403);
    assert.equal((await pedir(`/${doRh.id}`)).corpo.data.titulo, "Planejamento");

    assert.equal((await editar(doGestor.id, gestor)).status, 200);
    assert.equal((await editar(doGestor.id, rh)).status, 200);
  });
});

describe("reuniões: cadastro", () => {
  it("cria, edita e exclui, com os convidados e a auditoria", async () => {
    const evento = await novoEvento();
    const eu = { id: admin.id, nome: "admin@empresa.com" };
    assert.deepEqual(evento, {
      id: evento.id, titulo: "Planejamento", data: "2026-12-15", horaInicio: "09:00", horaFim: "10:30",
      local: "Sala 1", descricao: null, criadoPor: eu, participantes: [eu],
    });

    const outro = await criarUsuario("FUNCIONARIO");
    const editado = await pedir(`/${evento.id}`, { metodo: "PUT", corpo: dadosEvento({ participantes: [outro.id], local: "" }) });
    assert.equal(editado.status, 200);
    assert.deepEqual(editado.corpo.data.participantes, [{ id: outro.id, nome: "funcionario@empresa.com" }]);
    assert.equal(editado.corpo.data.local, null);

    assert.equal((await pedir(`/${evento.id}`, { metodo: "DELETE" })).status, 200);
    assert.equal((await pedir(`/${evento.id}`)).status, 404);
    // Os convites saíram junto com a reunião
    assert.equal((await pool.query(`SELECT 1 FROM "EventoParticipante"`)).rows.length, 0);

    const registros = await auditoriaDe("Evento");
    assert.deepEqual(registros.map((r) => r.acao), ["CRIAR", "EDITAR", "EXCLUIR"]);
    assert.equal(registros[0].usuarioId, admin.id);
    assert.deepEqual(registros[1].detalhes.anterior.participantes, [eu]);
    assert.equal(registros[1].detalhes.anterior.local, "Sala 1");
    assert.equal(registros[2].detalhes.anterior.participantes[0].id, outro.id);
  });

  it("recusa convidado inativo ou inexistente, sem gravar nada", async () => {
    const inativo = await criarUsuario("FINANCEIRO", { ativo: false });
    for (const id of [inativo.id, 9999]) {
      const r = await pedir("", { metodo: "POST", corpo: dadosEvento({ participantes: [admin.id, id] }) });
      assert.equal(r.status, 409);
      assert.equal(r.corpo.error, "Há convidado inativo ou que não existe mais.");
    }
    assert.equal((await pool.query(`SELECT 1 FROM "Evento"`)).rows.length, 0);
  });

  it("recusa fim antes do início e reunião sem convidados", async () => {
    const casos = [
      [{ horaFim: "08:00" }, "A hora de fim deve ser depois da hora de início."],
      [{ participantes: [] }, "Convide pelo menos uma pessoa."],
    ] as const;
    for (const [troca, mensagem] of casos) {
      const r = await pedir("", { metodo: "POST", corpo: dadosEvento(troca) });
      assert.equal(r.status, 400);
      assert.equal(r.corpo.error, mensagem);
    }
  });

  it("lista só as reuniões do mês pedido, em ordem", async () => {
    await novoEvento({ data: "2026-11-30" });
    await novoEvento({ data: "2026-12-31", titulo: "Fim do ano" });
    await novoEvento({ data: "2026-12-01", horaInicio: "14:00", horaFim: "15:00" });
    await novoEvento({ data: "2026-12-01" });
    await novoEvento({ data: "2027-01-01" });

    const lista = (await pedir("?mes=2026-12")).corpo.data;
    assert.deepEqual(
      lista.map((e: { data: string; horaInicio: string }) => `${e.data} ${e.horaInicio}`),
      ["2026-12-01 09:00", "2026-12-01 14:00", "2026-12-31 09:00"],
    );
    assert.equal((await pedir("?mes=2026-13")).status, 400);
  });

  it("convidáveis: usuários ativos, com o nome do colaborador quando há vínculo", async () => {
    const cargo = await criar(api, admin.token, "/api/cargos", dadosCargo());
    const colaborador = await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargo.id));
    await pool.query(`UPDATE "Colaborador" SET "usuarioId" = $1 WHERE id = $2`, [admin.id, colaborador.id]);
    const funcionario = await criarUsuario("FUNCIONARIO");
    await criarUsuario("FINANCEIRO", { ativo: false });

    const lista = (await pedir("/convidaveis")).corpo.data;
    assert.deepEqual(lista, [
      { id: admin.id, nome: "Ana Souza" },
      { id: funcionario.id, nome: "funcionario@empresa.com" },
    ]);
  });
});
