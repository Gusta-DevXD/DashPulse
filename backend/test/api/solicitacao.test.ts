import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { pool } from "../../src/shared/database/pool.js";
import { hojeNoBrasil, somarDias } from "../../src/shared/regras/datas.js";
import {
  auditoriaDe, criar, dadosCargo, dadosColaborador, ESTAGIO, limparBanco, logar, mudarStatus, PERFIS, subirApi, type Api,
} from "./ajuda.js";

// Datas relativas a hoje, para o teste não envelhecer
const HOJE = hojeNoBrasil();
const dia = (n: number) => somarDias(HOJE, n);
const CPFS = ["52998224725", "11144477735", "39053344705", "12345678909", "98765432100"];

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

// Cria o colaborador, com um período de férias completo, e liga ao usuário
async function ligar(usuarioId: number, cpf = CPFS[0]!, troca: object = {}): Promise<number> {
  const dados = dadosColaborador(cargoId, { cpf, dataAdmissao: dia(-400), ...troca });
  const { id } = await criar(api, admin.token, "/api/colaboradores", dados);
  await pool.query(`UPDATE "Colaborador" SET "usuarioId" = $2 WHERE id = $1`, [id, usuarioId]);
  return id;
}
const pedir = (token: string, caminho = "", opcoes: Parameters<Api["pedir"]>[1] = {}) =>
  api.pedir(`/api/solicitacoes${caminho}`, { token, ...opcoes });
const dados = (troca: object = {}) => ({ inicio: dia(60), fim: dia(74), observacao: "Viagem", ...troca });
const novoPedido = (token: string, troca: object = {}) => criar(api, token, "/api/solicitacoes", dados(troca));
const responder = (token: string, id: number, corpo: object) => pedir(token, `/${id}/resposta`, { metodo: "PATCH", corpo });
const cancelar = (token: string, id: number) => pedir(token, `/${id}/cancelamento`, { metodo: "PATCH" });
const ausencias = async () => (await api.pedir("/api/ausencias", { token: admin.token })).corpo.data;

// Segura o colaborador enquanto os pedidos chegam. Sem isso, um terminaria antes de o outro começar
async function aoMesmoTempo(colaboradorId: number, pedidos: () => ReturnType<Api["pedir"]>[]) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SELECT 1 FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`, [colaboradorId]);
    const respostas = pedidos();
    await esperar(200);
    await client.query("COMMIT");
    return await Promise.all(respostas);
  } finally {
    client.release();
  }
}

describe("solicitações: acesso", () => {
  it("todas as rotas exigem token", async () => {
    const rotas = [
      ["GET", ""], ["GET", "/minhas"], ["POST", ""], ["PATCH", "/minhas/vistas"], ["PATCH", "/1/cancelamento"], ["PATCH", "/1/resposta"],
    ] as const;
    for (const [metodo, caminho] of rotas) {
      assert.equal((await api.pedir(`/api/solicitacoes${caminho}`, { metodo })).status, 401, `${metodo} ${caminho}`);
    }
  });

  it("todo perfil pede e acompanha o seu; só ADMIN e RH veem e respondem os da equipe", async () => {
    // Um pedido de outra pessoa para cada um tentar responder
    const alvo = await ligar((await pool.query(`INSERT INTO "Usuario" (email, perfil) VALUES ('alvo@empresa.com', 'FUNCIONARIO') RETURNING id`)).rows[0].id, "28625587887");
    for (const [i, perfil] of PERFIS.entries()) {
      const { id, token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      await ligar(id, CPFS[i]);
      const { rows } = await pool.query(
        `INSERT INTO "Solicitacao" ("colaboradorId", inicio, fim) VALUES ($1, $2, $3) RETURNING id`, [alvo, dia(100 + i * 10), dia(105 + i * 10)],
      );
      const status = [
        (await pedir(token, "", { metodo: "POST", corpo: dados() })).status,
        (await pedir(token, "/minhas")).status,
        (await pedir(token, "/minhas/vistas", { metodo: "PATCH" })).status,
        (await pedir(token)).status,
        (await responder(token, rows[0].id, { aprovada: true })).status,
      ];
      const equipe = perfil === "ADMIN" || perfil === "RH" ? 200 : 403;
      assert.deepEqual(status, [201, 200, 200, equipe, equipe], perfil);
      assert.equal((await pedir(token, "/minhas")).corpo.data.length, 1, perfil);
    }
  });

  it("usuário sem colaborador não pede nem consulta", async () => {
    for (const r of [await pedir(admin.token, "/minhas"), await pedir(admin.token, "", { metodo: "POST", corpo: dados() })]) {
      assert.equal(r.status, 404);
      assert.equal(r.corpo.error, "Seu usuário não está ligado a um colaborador.");
    }
  });
});

describe("solicitações: do pedido à resposta", () => {
  it("aprovar lança as férias, avisa quem pediu e registra na auditoria", async () => {
    const ana = await logar(api, "FUNCIONARIO");
    const rh = await logar(api, "RH");
    const colaboradorId = await ligar(ana.id);

    const pedido = await novoPedido(ana.token);
    assert.deepEqual(
      [pedido.inicio, pedido.fim, pedido.dias, pedido.observacao, pedido.status, pedido.nova],
      [dia(60), dia(74), 15, "Viagem", "ABERTA", false],
    );
    assert.deepEqual(await ausencias(), []); // aberto não conta como férias

    const [naEquipe] = (await pedir(rh.token)).corpo.data;
    assert.deepEqual(
      [naEquipe.colaboradorNome, naEquipe.saldo, naEquipe.avisos, naEquipe.propria],
      ["Ana Souza", 30, [], false],
    );

    const resposta = await responder(rh.token, pedido.id, { aprovada: true });
    assert.equal(resposta.status, 200, resposta.corpo.error);
    assert.deepEqual([resposta.corpo.data.status, resposta.corpo.data.respondidaPor], ["APROVADA", rh.email]);
    const [ferias] = await ausencias();
    assert.deepEqual(
      [ferias.colaboradorId, ferias.tipo, ferias.inicio, ferias.fim, ferias.motivo],
      [colaboradorId, "FERIAS", dia(60), dia(74), null],
    );

    // Novidade até a própria pessoa ver: outra pessoa não apaga o aviso
    const minhas = async () => (await pedir(ana.token, "/minhas")).corpo.data[0];
    await pedir(rh.token, "/minhas/vistas", { metodo: "PATCH" });
    assert.deepEqual([(await minhas()).status, (await minhas()).nova], ["APROVADA", true]);
    await pedir(ana.token, "/minhas/vistas", { metodo: "PATCH" });
    assert.equal((await minhas()).nova, false);

    assert.deepEqual(
      (await auditoriaDe("Solicitacao")).map((r) => [r.usuarioId, r.acao, r.entidadeId]),
      [[ana.id, "CRIAR", pedido.id], [rh.id, "APROVAR", pedido.id]],
    );
    assert.deepEqual(
      (await auditoriaDe("Ausencia")).map((r) => [r.usuarioId, r.acao, r.entidadeId, r.detalhes]),
      [[rh.id, "CRIAR", ferias.id, { origem: "solicitacao", solicitacaoId: pedido.id }]],
    );
  });

  it("recusar guarda o motivo e não lança nada", async () => {
    const ana = await logar(api, "FUNCIONARIO");
    await ligar(ana.id);
    const { id } = await novoPedido(ana.token);

    assert.equal((await responder(admin.token, id, { aprovada: false })).status, 400);
    assert.equal((await responder(admin.token, id, { aprovada: false, motivo: "Período de balanço" })).status, 200);

    const [minha] = (await pedir(ana.token, "/minhas")).corpo.data;
    assert.deepEqual([minha.status, minha.motivoRecusa, minha.nova], ["RECUSADA", "Período de balanço", true]);
    assert.deepEqual(await ausencias(), []);
    assert.deepEqual((await auditoriaDe("Solicitacao")).map((r) => r.acao), ["CRIAR", "RECUSAR"]);
  });

  it("a pessoa cancela só o próprio pedido, e só enquanto está aberto", async () => {
    const ana = await logar(api, "FUNCIONARIO");
    const bia = await logar(api, "GESTOR");
    await ligar(ana.id);
    await ligar(bia.id, CPFS[1]);
    const { id } = await novoPedido(ana.token);

    assert.equal((await cancelar(bia.token, id)).status, 404);
    // Nem o ADMIN cancela pela pessoa: ele recusa
    assert.equal((await cancelar(admin.token, id)).status, 404);
    assert.equal((await cancelar(ana.token, id)).corpo.data.status, "CANCELADA");
    assert.equal((await cancelar(ana.token, id)).status, 409);
    assert.equal((await responder(admin.token, id, { aprovada: true })).status, 409);
    assert.deepEqual(await ausencias(), []);
    assert.deepEqual((await auditoriaDe("Solicitacao")).map((r) => r.acao), ["CRIAR", "CANCELAR"]);
  });

  it("recusa datas ocupadas por férias ou por outro pedido aberto; o pedido encerrado libera as datas", async () => {
    const ana = await logar(api, "FUNCIONARIO");
    const colaboradorId = await ligar(ana.id);
    await criar(api, admin.token, "/api/ausencias", { colaboradorId, tipo: "AFASTAMENTO", inicio: dia(40), fim: dia(45) });
    const erro = async (troca: object) => (await pedir(ana.token, "", { metodo: "POST", corpo: dados(troca) })).corpo.error;

    assert.equal(await erro({ inicio: dia(45), fim: dia(50) }), "Já há férias ou afastamento registrado nessas datas.");
    const { id } = await novoPedido(ana.token);
    assert.equal(await erro({ inicio: dia(74), fim: dia(80) }), "Já existe um pedido aberto nessas datas.");
    await novoPedido(ana.token, { inicio: dia(75), fim: dia(80) }); // encostado no outro: pode

    await cancelar(ana.token, id);
    await novoPedido(ana.token);
  });

  it("ninguém responde ao próprio pedido", async () => {
    const rh = await logar(api, "RH");
    await ligar(rh.id);
    const { id } = await novoPedido(rh.token);
    assert.equal((await pedir(rh.token)).corpo.data[0].propria, true);

    const r = await responder(rh.token, id, { aprovada: true });
    assert.equal(r.status, 409);
    assert.equal(r.corpo.error, "Outra pessoa precisa responder ao seu pedido.");
    assert.equal((await responder(admin.token, id, { aprovada: true })).status, 200);
  });

  it("confere as datas de novo na aprovação; se não der, o pedido continua aberto", async () => {
    const ana = await logar(api, "FUNCIONARIO");
    const colaboradorId = await ligar(ana.id);
    const { id } = await novoPedido(ana.token);
    // O RH lançou férias por fora depois do pedido
    await criar(api, admin.token, "/api/ausencias", { colaboradorId, tipo: "FERIAS", inicio: dia(70), fim: dia(79) });

    assert.equal((await responder(admin.token, id, { aprovada: true })).status, 409);
    assert.equal((await pedir(ana.token, "/minhas")).corpo.data[0].status, "ABERTA");
    assert.equal((await ausencias()).length, 1);
  });

  it("aprovar e recusar ao mesmo tempo: só uma resposta vale, e só a aprovação lança férias", async () => {
    const ana = await logar(api, "FUNCIONARIO");
    const rh = await logar(api, "RH");
    const colaboradorId = await ligar(ana.id);
    const { id } = await novoPedido(ana.token);

    const respostas = await aoMesmoTempo(colaboradorId, () => [
      responder(admin.token, id, { aprovada: true }), responder(rh.token, id, { aprovada: false, motivo: "Balanço" }),
    ]);
    assert.deepEqual(respostas.map((r) => r.status).sort(), [200, 409]);
    const { status } = (await pedir(ana.token, "/minhas")).corpo.data[0];
    assert.equal((await ausencias()).length, status === "APROVADA" ? 1 : 0, status);
  });

  it("dois pedidos ao mesmo tempo para as mesmas datas: só um entra", async () => {
    const ana = await logar(api, "FUNCIONARIO");
    const colaboradorId = await ligar(ana.id);
    const pedidos = await aoMesmoTempo(colaboradorId, () => [1, 2].map(() => pedir(ana.token, "", { metodo: "POST", corpo: dados() })));
    assert.deepEqual(pedidos.map((r) => r.status).sort(), [201, 409]);
  });

  it("quem foi desligado: o pedido aberto só pode ser recusado", async () => {
    const ana = await logar(api, "FUNCIONARIO");
    const colaboradorId = await ligar(ana.id);
    const { id } = await novoPedido(ana.token);
    await mudarStatus(api, admin.token, colaboradorId, false);

    assert.equal((await responder(admin.token, id, { aprovada: true })).status, 409);
    assert.equal((await responder(admin.token, id, { aprovada: false, motivo: "Desligamento" })).status, 200);
  });
});

describe("solicitações: lista da equipe", () => {
  it("traz os abertos primeiro, do início mais próximo, e filtra por status", async () => {
    const ana = await logar(api, "FUNCIONARIO");
    const bia = await logar(api, "GESTOR");
    await ligar(ana.id);
    const cargoDeEstagio = await criar(api, admin.token, "/api/cargos", dadosCargo({ nome: "Estágio", cargaHorariaSemanal: 30 }));
    await ligar(bia.id, CPFS[1], { nome: "Bia Lima", ...ESTAGIO, cargoId: cargoDeEstagio.id, dataAdmissao: dia(-100), dataFim: dia(200) });
    const recusado = await novoPedido(ana.token, { inicio: dia(20), fim: dia(30) });
    await responder(admin.token, recusado.id, { aprovada: false, motivo: "Balanço" });
    const longe = await novoPedido(ana.token, { inicio: dia(90), fim: dia(130) });
    const perto = await novoPedido(bia.token, { inicio: dia(50), fim: dia(51) }); // estágio: 2 dias

    const lista = (await pedir(admin.token)).corpo.data;
    assert.deepEqual(lista.map((s: { id: number }) => s.id), [perto.id, longe.id, recusado.id]);
    assert.deepEqual(lista.map((s: { saldo: number | null }) => s.saldo), [null, 30, null]);
    assert.deepEqual(lista[1].avisos, ["Passa do saldo: pede 41 dias e tem 30."]);

    const abertas = (await pedir(admin.token, "?status=ABERTA")).corpo.data;
    assert.deepEqual(abertas.map((s: { id: number }) => s.id), [perto.id, longe.id]);
    assert.equal((await pedir(admin.token, "?status=PENDENTE")).status, 400);
  });
});
