import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { hojeNoBrasil, somarDias } from "../../src/shared/regras/datas.js";
import { criar, criarUsuario, dadosCargo, dadosColaborador, limparBanco, logar, mudarStatus, PERFIS, subirApi, type Api } from "./ajuda.js";

// Datas relativas a hoje, para o teste não envelhecer
const HOJE = hojeNoBrasil();
const dia = (n: number) => somarDias(HOJE, n);
const MES = HOJE.slice(0, 7);
const PDF = Buffer.from("%PDF-1.7 teste");

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let cargoId: number;
let colaboradorId: number; // Ana Souza
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  cargoId = (await criar(api, admin.token, "/api/cargos", dadosCargo())).id;
  colaboradorId = (await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, { dataAdmissao: dia(-400) }))).id;
});
afterEach(() => api.fechar());
after(() => pool.end());

interface Linha {
  quando: string; autor: string; entidade: string; acao: string;
  tipo: string | null; nome: string | null; colaboradorId: number | null; quantidade: number;
}
const CAMPOS = ["acao", "autor", "colaboradorId", "entidade", "nome", "quando", "quantidade", "tipo"];

async function listar(token = admin.token): Promise<Linha[]> {
  const r = await api.pedir("/api/alteracoes", { token });
  assert.equal(r.status, 200, r.corpo?.error);
  // Em qualquer teste: nada além destes campos sai da API (salário, CPF, motivo, nome do arquivo)
  for (const linha of r.corpo.data) assert.deepEqual(Object.keys(linha).sort(), CAMPOS);
  return r.corpo.data;
}
// As linhas mais novas: o que mudou, tipo, nome, de quem é e quantidade
const topo = async (n: number, token?: string) =>
  (await listar(token)).slice(0, n).map((l) => [`${l.entidade}.${l.acao}`, l.tipo, l.nome, l.colaboradorId, l.quantidade]);

const excluir = async (caminho: string) =>
  assert.equal((await api.pedir(caminho, { metodo: "DELETE", token: admin.token })).status, 200, caminho);
const novaFalta = (data = dia(-1)) => criar(api, admin.token, "/api/faltas", { colaboradorId, data, justificada: false, motivo: "Não avisou" });
const enviarArquivo = async (caminho: string, token = admin.token) => {
  const headers = { "Content-Type": "application/pdf", "X-Nome-Arquivo": "laudo-da-ana.pdf" };
  const r = await api.pedir(caminho, { metodo: "POST", token, corpo: PDF, headers });
  assert.equal(r.status, 201, r.corpo?.error);
  return r.corpo.data;
};
const responder = async (id: number, corpo: object) =>
  assert.equal((await api.pedir(`/api/solicitacoes/${id}/resposta`, { metodo: "PATCH", token: admin.token, corpo })).status, 200);

// Um funcionário com login, ligado ao cadastro da Ana
async function logarAna() {
  const ana = await logar(api, "FUNCIONARIO");
  await pool.query(`UPDATE "Colaborador" SET "usuarioId" = $2 WHERE id = $1`, [colaboradorId, ana.id]);
  return ana;
}
// As duas alterações que todo teste já tem, da mais nova para a mais antiga
const preparo = () => [["Colaborador.CRIAR", null, "Ana Souza", colaboradorId, 1], ["Cargo.CRIAR", null, "Analista", null, 1]];

describe("últimas alterações: acesso", () => {
  it("exige token; só ADMIN e RH veem", async () => {
    assert.equal((await api.pedir("/api/alteracoes")).status, 401);
    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const esperado = perfil === "ADMIN" || perfil === "RH" ? 200 : 403;
      assert.equal((await api.pedir("/api/alteracoes", { token })).status, esperado, perfil);
    }
  });

  it("alteração de usuário aparece só para o ADMIN", async () => {
    const rh = await logar(api, "RH");
    await criar(api, admin.token, "/api/usuarios", { email: "maria@empresa.com", perfil: "GESTOR" });
    assert.deepEqual(await topo(1), [["Usuario.CRIAR", null, "maria@empresa.com", null, 1]]);
    assert.deepEqual(await topo(8, rh.token), preparo());
  });
});

describe("últimas alterações: o que cada linha diz", () => {
  it("quem, o quê, de quem e quando; acessos ficam de fora", async () => {
    const rh = await logar(api, "RH");
    await criar(api, rh.token, "/api/faltas", { colaboradorId, data: dia(-1), justificada: true, motivo: "Consulta" });

    const linhas = await listar();
    assert.equal(linhas.length, 3); // a falta, o colaborador e o cargo: os dois logins não contam
    const { quando, ...resto } = linhas[0]!;
    assert.deepEqual(resto, {
      autor: "rh@empresa.com", entidade: "Falta", acao: "CRIAR", tipo: null, nome: "Ana Souza", colaboradorId, quantidade: 1,
    });
    assert.ok(Math.abs(Date.now() - Date.parse(quando)) < 60_000, quando);
  });

  it("cada assunto leva o próprio nome, também depois de excluído", async () => {
    const semana = { domingo: 0, segunda: 480, terca: 480, quarta: 480, quinta: 480, sexta: 480, sabado: 0 };
    const vale = { base: "MENSAL", valorPadrao: 100, descontaFaltas: false, ativo: true };
    const tipoId = (await criar(api, admin.token, "/api/tipos-vale", { nome: "Alimentação", ...vale })).id;
    await pool.query(`UPDATE "Colaborador" SET "controleHorasDesde" = $1`, [dia(-30)]);

    // Rota, corpo, entidade, tipo, nome e de qual colaborador é
    const casos: [string, object, string, string | null, string, number | null][] = [
      ["/api/cargos", dadosCargo({ nome: "Auxiliar" }), "Cargo", null, "Auxiliar", null],
      ["/api/feriados", { data: dia(40), nome: "Aniversário da cidade" }, "Feriado", null, "Aniversário da cidade", null],
      ["/api/horarios", { nome: "Comercial", ...semana }, "Horario", null, "Comercial", null],
      ["/api/tipos-vale", { nome: "Transporte", ...vale }, "TipoVale", null, "Transporte", null],
      ["/api/eventos", { titulo: "Metas", data: dia(5), horaInicio: "09:00", horaFim: "10:00", local: null, descricao: null, participantes: [admin.id] }, "Evento", null, "Metas", null],
      ["/api/ausencias", { colaboradorId, tipo: "FERIAS", inicio: dia(30), fim: dia(39) }, "Ausencia", "FERIAS", "Ana Souza", colaboradorId],
      ["/api/ausencias", { colaboradorId, tipo: "AFASTAMENTO", inicio: dia(-9), fim: dia(-5), motivo: "Cirurgia" }, "Ausencia", "AFASTAMENTO", "Ana Souza", colaboradorId],
      ["/api/faltas", { colaboradorId, data: dia(-1), justificada: true, motivo: "Consulta" }, "Falta", null, "Ana Souza", colaboradorId],
      ["/api/exames", { colaboradorId, tipo: "PERIODICO", dataRealizacao: dia(-20), dataVencimento: dia(345) }, "Exame", null, "Ana Souza", colaboradorId],
      ["/api/vales", { colaboradorId, tipoId, valor: 100, inicio: `${MES}-01`, fim: null }, "ValeColaborador", null, "Ana Souza", colaboradorId],
      ["/api/banco-horas/ajustes", { colaboradorId, data: HOJE, minutos: 60, tipo: "AJUSTE", motivo: "Acordo" }, "AjusteHoras", null, "Ana Souza", colaboradorId],
    ];
    for (const [rota, corpo, entidade, tipo, nome, de] of casos) {
      const { id } = await criar(api, admin.token, rota, corpo);
      const criado = [`${entidade}.CRIAR`, tipo, nome, de, 1];
      assert.deepEqual(await topo(1), [criado]);
      await excluir(`${rota}/${id}`);
      // A linha da criação segue com o nome, que agora só existe no registro da exclusão
      assert.deepEqual(await topo(2), [[`${entidade}.EXCLUIR`, tipo, nome, de, 1], criado]);
    }
  });

  it("fechamento dos vales leva o mês: fechar, pagar, desmarcar e reabrir", async () => {
    const tipo = await criar(api, admin.token, "/api/tipos-vale", { nome: "Alimentação", base: "MENSAL", valorPadrao: 100, descontaFaltas: false, ativo: true });
    const vale = await criar(api, admin.token, "/api/vales", { colaboradorId, tipoId: tipo.id, valor: 100, inicio: `${MES}-01`, fim: null });
    const { id, itens } = await criar(api, admin.token, "/api/fechamentos-vale", { mes: MES, itens: [{ valeId: vale.id, total: 100 }] });
    for (const pagoEm of [HOJE, null]) {
      const corpo = { pagoEm, itens: [itens[0].id] };
      assert.equal((await api.pedir(`/api/fechamentos-vale/${id}/pagamento`, { metodo: "PATCH", token: admin.token, corpo })).status, 200);
    }
    await excluir(`/api/fechamentos-vale/${id}`);
    assert.deepEqual(await topo(4), ["EXCLUIR", "EDITAR", "EDITAR", "CRIAR"].map((acao) => [`FechamentoVale.${acao}`, null, MES, null, 1]));
  });

  it("anexo diz de quem é, e o download não aparece", async () => {
    const { id } = await enviarArquivo(`/api/anexos?colaboradorId=${colaboradorId}&tipo=CONTRATO`);
    assert.equal((await api.pedir(`/api/anexos/${id}/arquivo`, { token: admin.token })).status, 200);
    assert.deepEqual(await topo(2), [["Anexo.CRIAR", null, "Ana Souza", colaboradorId, 1], preparo()[0]]);
    await excluir(`/api/anexos/${id}`);
    assert.deepEqual((await topo(2)).map(([oQue, , nome]) => [oQue, nome]), [["Anexo.EXCLUIR", "Ana Souza"], ["Anexo.CRIAR", "Ana Souza"]]);
  });
});

describe("últimas alterações: uma operação, uma linha", () => {
  it("pedido de férias só aparece quando é respondido, sem a linha do lançamento", async () => {
    const ana = await logarAna();
    const { id } = await criar(api, ana.token, "/api/solicitacoes", { inicio: dia(60), fim: dia(69) });
    assert.deepEqual(await topo(8), preparo());
    await responder(id, { aprovada: true });
    assert.deepEqual(await topo(8), [["Solicitacao.APROVAR", "FERIAS", "Ana Souza", colaboradorId, 1], ...preparo()]);
  });

  it("atestado enviado ou cancelado não aparece, nem pelo anexo; a resposta, sim", async () => {
    const ana = await logarAna();
    const enviar = () => enviarArquivo(`/api/solicitacoes/atestados?inicio=${dia(-2)}&fim=${dia(1)}`, ana.token);
    const { id: cancelado } = await enviar();
    assert.equal((await api.pedir(`/api/solicitacoes/${cancelado}/cancelamento`, { metodo: "PATCH", token: ana.token })).status, 200);
    const { id: recusado } = await enviar();
    assert.deepEqual(await topo(8), preparo());

    await responder(recusado, { aprovada: false, motivo: "Ilegível" });
    // Aceito como afastamento: retira a falta e o anexo dela, e lança o período
    const falta = await novaFalta(dia(-2));
    await enviarArquivo(`/api/anexos?faltaId=${falta.id}`);
    const { id: aceito } = await enviar();
    await responder(aceito, { aprovada: true, lancamento: "AFASTAMENTO" });
    assert.deepEqual((await topo(4)).map(([oQue, tipo]) => [oQue, tipo]), [
      ["Solicitacao.APROVAR", "ATESTADO"], ["Anexo.CRIAR", null], ["Falta.CRIAR", null], ["Solicitacao.RECUSAR", "ATESTADO"],
    ]);
  });

  it("falta excluída com anexo é a falta; colaborador desativado com login é o colaborador, também para o RH", async () => {
    const falta = await novaFalta();
    await enviarArquivo(`/api/anexos?faltaId=${falta.id}`);
    await excluir(`/api/faltas/${falta.id}`);
    // O anexo que saiu junto continua com o nome da Ana, nunca com o do arquivo
    assert.deepEqual(await topo(3), ["Falta.EXCLUIR", "Anexo.CRIAR", "Falta.CRIAR"].map((oQue) => [oQue, null, "Ana Souza", colaboradorId, 1]));

    const { id } = await criarUsuario("FUNCIONARIO");
    await pool.query(`UPDATE "Colaborador" SET "usuarioId" = $2 WHERE id = $1`, [colaboradorId, id]);
    assert.equal((await mudarStatus(api, admin.token, colaboradorId, false)).status, 200);
    const rh = await logar(api, "RH");
    for (const token of [admin.token, rh.token]) {
      assert.deepEqual((await topo(2, token)).map(([oQue]) => oQue), ["Colaborador.DESATIVAR", "Falta.EXCLUIR"]);
    }
  });

  it("importação é uma linha com o total, sem o nome de ninguém", async () => {
    const colaboradores = [["Bruno Reis", "11144477735"], ["Carla Dias", "39053344705"]].map(([nome, cpf]) => dadosColaborador(cargoId, { nome, cpf }));
    const r = await api.pedir("/api/colaboradores/importar", { metodo: "POST", token: admin.token, corpo: { confirmar: true, colaboradores } });
    assert.equal(r.corpo.data.importados, 2);
    assert.deepEqual(await topo(8), [["Colaborador.CRIAR", null, null, null, 2], ...preparo()]);
  });
});

describe("últimas alterações: volume", () => {
  // Registros gravados direto na tabela, depois dos que o preparo criou
  const gravar = (entidade: string, acao: string, quantos: number, porOperacao: number) => pool.query(
    `INSERT INTO "LogAuditoria" ("usuarioId", entidade, acao, "entidadeId", "criadoEm")
     SELECT $1, $2, $3, $4, now() + (n / $6::int) * interval '1 second' FROM generate_series(0, $5::int - 1) n`,
    [admin.id, entidade, acao, colaboradorId, quantos, porOperacao],
  );

  it("milhares de acessos e marcações por cima não escondem as alterações", async () => {
    await gravar("Usuario", "LOGIN", 3000, 1);
    await gravar("Marcacao", "CRIAR", 3000, 1);
    assert.deepEqual(await topo(8), preparo());
  });

  it("cabem 8 importações cheias, de 200 pessoas cada", async () => {
    await gravar("Colaborador", "CRIAR", 1600, 200);
    assert.deepEqual((await topo(8)).map(([, , , , quantidade]) => quantidade), [200, 200, 200, 200, 200, 200, 200, 200]);
  });
});
