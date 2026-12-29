import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { pool } from "../../src/shared/database/pool.js";
import { hojeNoBrasil, somarDias } from "../../src/shared/regras/datas.js";
import { auditoriaDe, criar, dadosCargo, dadosColaborador, limparBanco, logar, subirApi, type Api } from "./ajuda.js";

// Datas relativas a hoje, para o teste não envelhecer
const HOJE = hojeNoBrasil();
const dia = (n: number) => somarDias(HOJE, n);
const PDF = Buffer.from("%PDF-1.7 teste");

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let ana: Awaited<ReturnType<typeof logar>>;
let cargoId: number;
let colaboradorId: number; // da Ana
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  ana = await logar(api, "FUNCIONARIO");
  cargoId = (await criar(api, admin.token, "/api/cargos", dadosCargo())).id;
  colaboradorId = await ligar(ana.id, "52998224725");
});
afterEach(() => api.fechar());
after(() => pool.end());

async function ligar(usuarioId: number, cpf: string): Promise<number> {
  const { id } = await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, { cpf, dataAdmissao: dia(-400) }));
  await pool.query(`UPDATE "Colaborador" SET "usuarioId" = $2 WHERE id = $1`, [id, usuarioId]);
  return id;
}

// Atestado de anteontem até amanhã, a não ser que o teste passe outras datas
function enviar(token = ana.token, { inicio = dia(-2), fim = dia(1), nome = "atestado.pdf", tipo = "application/pdf", corpo = PDF as unknown } = {}) {
  const headers = { "Content-Type": tipo, "X-Nome-Arquivo": encodeURIComponent(nome) };
  return api.pedir(`/api/solicitacoes/atestados?inicio=${inicio}&fim=${fim}`, { metodo: "POST", token, corpo, headers });
}
async function novoAtestado(token = ana.token, troca: Parameters<typeof enviar>[1] = {}) {
  const r = await enviar(token, troca);
  assert.equal(r.status, 201, r.corpo?.error);
  return r.corpo.data;
}
const responder = (id: number, corpo: object, token = admin.token) =>
  api.pedir(`/api/solicitacoes/${id}/resposta`, { metodo: "PATCH", token, corpo });
const aprovar = (id: number, lancamento: string, token = admin.token) => responder(id, { aprovada: true, lancamento }, token);
const cancelar = (id: number, token = ana.token) => api.pedir(`/api/solicitacoes/${id}/cancelamento`, { metodo: "PATCH", token });
const baixar = (id: number, token = ana.token) => api.pedir(`/api/solicitacoes/${id}/arquivo`, { token });
const ler = async (caminho: string, token = admin.token) => (await api.pedir(caminho, { token })).corpo.data;
const faltas = async () => (await ler("/api/faltas")).map((f: { data: string; justificada: boolean; motivo: string }) => [f.data, f.justificada, f.motivo]).reverse();
const novaFalta = (data: string, troca: object = {}) => criar(api, admin.token, "/api/faltas", { colaboradorId, data, justificada: false, ...troca });

describe("atestados: enviar", () => {
  it("guarda o pedido com o arquivo, sem lançar nada, e registra na auditoria", async () => {
    const atestado = await novoAtestado();
    assert.deepEqual(
      [atestado.tipo, atestado.status, atestado.dias, atestado.arquivo, atestado.lancamento, atestado.observacao],
      ["ATESTADO", "ABERTA", 4, { nome: "atestado.pdf", tamanho: PDF.length }, null, null],
    );
    assert.deepEqual([await faltas(), await ler("/api/ausencias")], [[], []]);
    assert.deepEqual((await auditoriaDe("Solicitacao")).map((r) => [r.usuarioId, r.acao]), [[ana.id, "CRIAR"]]);
    assert.deepEqual((await auditoriaDe("Anexo")).map((r) => [r.usuarioId, r.acao]), [[ana.id, "CRIAR"]]);
  });

  it("exige token e um colaborador ligado, e não grava arquivo recusado", async () => {
    assert.equal((await api.pedir("/api/solicitacoes/atestados", { metodo: "POST" })).status, 401);
    assert.equal((await api.pedir("/api/solicitacoes/1/arquivo")).status, 401);
    assert.equal((await enviar(admin.token)).status, 404); // o ADMIN não está ligado a um colaborador
    assert.equal((await enviar(ana.token, { nome: "atestado.html" })).status, 415);
    assert.equal((await enviar(ana.token, { corpo: Buffer.alloc(3 * 1024 * 1024 + 1) })).status, 413);
    assert.equal((await enviar(ana.token, { inicio: dia(1) })).status, 400);
    const { rows } = await pool.query(`SELECT (SELECT count(*) FROM "Anexo")::int AS a, (SELECT count(*) FROM "Solicitacao")::int AS s`);
    assert.deepEqual(rows[0], { a: 0, s: 0 });
  });

  it("falta e férias nas datas não barram; outro atestado aberto, sim; pedido de férias não se mistura", async () => {
    await novaFalta(dia(-2));
    await criar(api, admin.token, "/api/ausencias", { colaboradorId, tipo: "FERIAS", inicio: dia(-1), fim: dia(10) });
    await novoAtestado();
    assert.equal((await enviar(ana.token, { inicio: dia(0), fim: dia(3) })).status, 409);
    await novoAtestado(ana.token, { inicio: dia(-5), fim: dia(-3) }); // encostado no outro: pode

    // Um atestado aberto até o dia 20 não impede de pedir férias a partir do dia 15
    await cancelar(1);
    await novoAtestado(ana.token, { inicio: dia(0), fim: dia(20) });
    await criar(api, ana.token, "/api/solicitacoes", { inicio: dia(15), fim: dia(25) });
  });

  it("aceita 5 envios em 24 horas, contando os cancelados", async () => {
    for (let i = 0; i < 5; i++) await cancelar((await novoAtestado()).id);
    const r = await enviar();
    assert.equal(r.status, 429);
    assert.equal(r.corpo.error, "Você já enviou 5 atestados em 24 horas. Tente amanhã ou fale com o RH.");
    await pool.query(`UPDATE "Solicitacao" SET "criadaEm" = now() - interval '25 hours' WHERE id = 1`);
    await novoAtestado();
  });
});

describe("atestados: aprovar", () => {
  it("como faltas: cria os dias que faltam, inclusive amanhã, e justifica a que já existia com o motivo dela", async () => {
    const injustificada = await novaFalta(dia(-2), { motivo: "Não avisou" });
    await novaFalta(dia(-1), { justificada: true, motivo: "Abono" });
    const { id } = await novoAtestado();

    const [naEquipe] = await ler("/api/solicitacoes?status=ABERTA");
    assert.deepEqual([naEquipe.sugestao, naEquipe.saldo], ["FALTAS", null]);
    assert.deepEqual(naEquipe.avisos, [
      "Enviado 2 dias depois do início.",
      "Já há 2 faltas nessas datas: elas passam a justificadas ou, no afastamento, são retiradas.",
    ]);

    const r = await aprovar(id, "FALTAS");
    assert.equal(r.status, 200, r.corpo.error);
    assert.deepEqual([r.corpo.data.status, r.corpo.data.lancamento], ["APROVADA", "FALTAS"]);
    assert.deepEqual(await faltas(), [
      [dia(-2), true, "Não avisou"], [dia(-1), true, "Abono"], [dia(0), true, "Atestado médico"], [dia(1), true, "Atestado médico"],
    ]);
    assert.deepEqual(await ler("/api/ausencias"), []);

    // A que já era justificada não muda, então não entra na auditoria
    const auditoria = (await auditoriaDe("Falta")).slice(2);
    assert.deepEqual(auditoria.map((a) => a.acao), ["EDITAR", "CRIAR", "CRIAR"]);
    assert.deepEqual(auditoria[0].detalhes, { anterior: injustificada, origem: "solicitacao", solicitacaoId: id });
  });

  it("como faltas: pula a folga do horário e o feriado", async () => {
    // Um horário com folga só no dia da semana de anteontem
    const nomes = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
    const folga = nomes[new Date(`${dia(-2)}T00:00:00Z`).getUTCDay()];
    const { rows } = await pool.query(
      `INSERT INTO "Horario" (nome, ${nomes.join(", ")}) VALUES ('Teste', ${nomes.map((n) => (n === folga ? 0 : 480)).join(", ")}) RETURNING id`,
    );
    await pool.query(`UPDATE "Colaborador" SET "horarioId" = $1 WHERE id = $2`, [rows[0].id, colaboradorId]);
    await criar(api, admin.token, "/api/feriados", { data: dia(-1), nome: "Feriado de teste" });

    await aprovar((await novoAtestado()).id, "FALTAS");
    assert.deepEqual((await faltas()).map(([data]: string[]) => data), [dia(0), dia(1)]);

    // Só a folga e o feriado: nada a lançar como falta, e o pedido continua aberto
    const { id } = await novoAtestado(ana.token, { inicio: dia(-2), fim: dia(-1) });
    assert.equal((await aprovar(id, "FALTAS")).status, 409);
    assert.equal((await aprovar(id, "AFASTAMENTO")).status, 200);
  });

  it("como afastamento: retira as faltas, guardando como eram e os arquivos delas", async () => {
    const falta = await novaFalta(dia(-1));
    const headers = { "Content-Type": "application/pdf", "X-Nome-Arquivo": "antigo.pdf" };
    await api.pedir(`/api/anexos?faltaId=${falta.id}`, { metodo: "POST", token: admin.token, corpo: PDF, headers });
    const { id } = await novoAtestado();

    assert.equal((await aprovar(id, "AFASTAMENTO")).status, 200);
    assert.deepEqual(await faltas(), []);
    const [afastamento] = await ler("/api/ausencias");
    assert.deepEqual(
      [afastamento.tipo, afastamento.inicio, afastamento.fim, afastamento.motivo], ["AFASTAMENTO", dia(-2), dia(1), "Atestado médico"],
    );
    assert.deepEqual((await auditoriaDe("Falta")).at(-1).detalhes, { anterior: falta, origem: "solicitacao", solicitacaoId: id });
    const { rows } = await pool.query(`SELECT "nomeArquivo" FROM "AnexoExcluido"`);
    assert.deepEqual(rows, [{ nomeArquivo: "antigo.pdf" }]);
    assert.equal((await baixar(id)).status, 200); // o atestado continua no pedido
  });

  it("férias nas datas: 409, nada muda e o pedido continua aberto", async () => {
    await novaFalta(dia(-2));
    await criar(api, admin.token, "/api/ausencias", { colaboradorId, tipo: "FERIAS", inicio: dia(1), fim: dia(10) });
    const { id } = await novoAtestado();
    for (const lancamento of ["FALTAS", "AFASTAMENTO"]) assert.equal((await aprovar(id, lancamento)).status, 409);
    assert.deepEqual(await faltas(), [[dia(-2), false, null]]);
    assert.equal((await ler("/api/solicitacoes/minhas", ana.token))[0].status, "ABERTA");
  });

  it("duas aprovações ao mesmo tempo: só uma vale, e nada é lançado em dobro", async () => {
    const rh = await logar(api, "RH");
    const { id } = await novoAtestado();
    const client = await pool.connect();
    try {
      // Segura o colaborador enquanto as duas chegam. Sem isso, uma terminaria antes de a outra começar
      await client.query("BEGIN");
      await client.query(`SELECT 1 FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`, [colaboradorId]);
      const respostas = [aprovar(id, "FALTAS"), aprovar(id, "AFASTAMENTO", rh.token)];
      await esperar(200);
      await client.query("COMMIT");
      assert.deepEqual((await Promise.all(respostas)).map((r) => r.status).sort(), [200, 409]);
    } finally {
      client.release();
    }
    const lancadas = [(await faltas()).length, (await ler("/api/ausencias")).length];
    assert.ok(String(lancadas) === "4,0" || String(lancadas) === "0,1", String(lancadas));
  });
});

describe("atestados: arquivo", () => {
  it("baixam a própria pessoa, ADMIN e RH, com auditoria; para os outros é 404 e nada é registrado", async () => {
    const rh = await logar(api, "RH");
    const gestor = await logar(api, "GESTOR");
    await ligar(gestor.id, "11144477735");
    const { id } = await novoAtestado();

    const r = await baixar(id);
    assert.deepEqual([r.status, r.headers.get("content-type"), r.bytes.equals(PDF)], [200, "application/pdf", true]);
    assert.match(r.headers.get("content-disposition")!, /^attachment/);
    assert.equal((await baixar(id, admin.token)).status, 200);
    assert.equal((await baixar(id, rh.token)).status, 200);
    assert.equal((await baixar(id, gestor.token)).status, 404);
    assert.equal((await baixar(99)).status, 404);
    const downloads = (await auditoriaDe("Anexo")).filter((a) => a.acao === "BAIXAR").map((a) => a.usuarioId);
    assert.deepEqual(downloads, [ana.id, admin.id, rh.id]);
  });

  it("recusado, o arquivo continua no pedido; cancelado, sai da tela e fica guardado", async () => {
    const recusado = await novoAtestado();
    assert.equal((await responder(recusado.id, { aprovada: false, motivo: "Foto ilegível" })).status, 200);
    assert.equal((await baixar(recusado.id)).status, 200);

    const cancelado = await novoAtestado();
    const r = await cancelar(cancelado.id);
    assert.deepEqual([r.corpo.data.status, r.corpo.data.arquivo], ["CANCELADA", null]);
    for (const token of [ana.token, admin.token]) assert.equal((await baixar(cancelado.id, token)).status, 404);
    const { rows } = await pool.query(`SELECT "solicitacaoId", conteudo, "excluidoPorId" FROM "AnexoExcluido"`);
    assert.deepEqual([rows.length, rows[0].solicitacaoId, rows[0].conteudo.equals(PDF), rows[0].excluidoPorId], [1, cancelado.id, true, ana.id]);
    assert.deepEqual(await faltas(), []);
  });

  it("não aparece nos documentos do colaborador; na falta, só depois de aprovado, e não pode ser excluído", async () => {
    const falta = await novaFalta(dia(-1));
    const { id } = await novoAtestado();
    const daFalta = async () => (await ler(`/api/anexos?faltaId=${falta.id}`)).map((a: { solicitacaoId: number }) => a.solicitacaoId);
    assert.deepEqual(await ler(`/api/anexos?colaboradorId=${colaboradorId}`), []);
    assert.deepEqual(await daFalta(), []);

    await aprovar(id, "FALTAS");
    assert.deepEqual(await daFalta(), [id]);
    assert.deepEqual(await ler(`/api/anexos?colaboradorId=${colaboradorId}`), []);

    const { rows } = await pool.query(`SELECT id FROM "Anexo"`);
    const excluir = await api.pedir(`/api/anexos/${rows[0].id}`, { metodo: "DELETE", token: admin.token });
    assert.equal(excluir.status, 409);
    assert.equal((await baixar(id)).status, 200);

    // Uma falta fora do período não mostra o atestado, e excluir a falta não leva o arquivo junto
    const outra = await novaFalta(dia(-10));
    assert.deepEqual(await ler(`/api/anexos?faltaId=${outra.id}`), []);
    assert.equal((await api.pedir(`/api/faltas/${falta.id}`, { metodo: "DELETE", token: admin.token })).status, 200);
    assert.equal((await baixar(id)).status, 200);
  });
});
