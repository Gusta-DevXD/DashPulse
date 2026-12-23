import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  ConferenciaPedido, ISolicitacaoRepository, Solicitacao,
} from "../../src/modules/solicitacao/interfaces/solicitacao.interfaces.js";
import { SolicitacaoService } from "../../src/modules/solicitacao/services/solicitacao.service.js";
import { hojeNoBrasil, somarAnos, somarDias } from "../../src/shared/regras/datas.js";

// Datas relativas a hoje, para o teste não envelhecer
const HOJE = hojeNoBrasil();
const DADOS = { inicio: somarDias(HOJE, 60), fim: somarDias(HOJE, 74) }; // 15 dias
const DONO = 7; // o usuário que pediu
const RH = 1;

const SOLICITACAO: Solicitacao = {
  id: 1, colaboradorId: 3, colaboradorNome: "Ana Souza", donoId: DONO, colaboradorAtivo: true,
  ...DADOS, observacao: null, status: "ABERTA", criadaEm: new Date(),
  respondidaPor: null, respondidaEm: null, motivoRecusa: null, nova: false,
  admissao: somarDias(HOJE, -400), tipoContrato: "CLT", ferias: [], faltas: [],
};
const PERIODO_LIVRE = { admissao: SOLICITACAO.admissao, sobrepoe: false, temFalta: false };
const LIVRE: ConferenciaPedido = { ...PERIODO_LIVRE, ativo: true, tipoContrato: "CLT", outroPedido: false };

// Repository falso: o banco "encontra" a conferência e o pedido passados.
// "gravou" diz se a gravação passou pelas regras do service
function montar({ conferencia = LIVRE, solicitacao = SOLICITACAO, trocas = {} }: {
  conferencia?: ConferenciaPedido; solicitacao?: Solicitacao; trocas?: Partial<ISolicitacaoRepository>;
} = {}) {
  const estado = { gravou: false };
  const gravar = () => {
    estado.gravou = true;
    return solicitacao;
  };
  const repository: ISolicitacaoRepository = {
    async listar() { return [solicitacao]; },
    async listarDoUsuario() { return [solicitacao]; },
    async criar(_dados, _usuarioId, validar) {
      validar(conferencia);
      return gravar();
    },
    async cancelar(_id, _usuarioId, validar) {
      validar(solicitacao);
      return gravar();
    },
    async responder(_id, resposta, _usuarioId, validar) {
      validar(solicitacao, resposta.aprovada ? conferencia : null);
      return gravar();
    },
    async marcarVistas() {},
    ...trocas,
  };
  return { service: new SolicitacaoService(repository), estado };
}

describe("solicitações: pedir", () => {
  it("recusa entrada inválida sem ir ao banco", async () => {
    const { service } = montar({ trocas: { criar: () => assert.fail("não deveria gravar") } });
    const casos = [
      [undefined, "Envie os dados do pedido."],
      [{ ...DADOS, inicio: somarDias(HOJE, -1) }, "O início não pode ser antes de hoje."],
      [{ inicio: somarDias(somarAnos(HOJE, 1), 1), fim: "2999-01-01" }, "O início não pode passar de um ano à frente."],
      [{ ...DADOS, fim: somarDias(HOJE, 59) }, "O fim não pode ser antes do início."],
      [{ ...DADOS, observacao: "a".repeat(501) }, "A observação deve ter no máximo 500 caracteres."],
    ] as const;
    for (const [dados, message] of casos) {
      await assert.rejects(service.pedir(dados, DONO), { status: 400, codigo: "VALIDACAO_INVALIDA", message });
    }
  });

  it("recusa o que o banco mostrou ser impossível, sem gravar", async () => {
    const casos = [
      [{ ativo: false }, { status: 409, codigo: "COLABORADOR_INATIVO" }],
      [{ admissao: somarDias(HOJE, 90) }, { status: 400, codigo: "ANTES_DA_ADMISSAO" }],
      [{ sobrepoe: true }, { status: 409, codigo: "AUSENCIA_SOBREPOSTA" }],
      [{ temFalta: true }, { status: 409, codigo: "FALTA_NO_PERIODO" }],
      [{ outroPedido: true }, { status: 409, codigo: "PEDIDO_SOBREPOSTO" }],
    ] as const;
    for (const [troca, esperado] of casos) {
      const { service, estado } = montar({ conferencia: { ...LIVRE, ...troca } });
      await assert.rejects(service.pedir(DADOS, DONO), esperado);
      assert.equal(estado.gravou, false, esperado.codigo);
    }
  });

  it("exige 5 dias na CLT, mas não no estágio", async () => {
    const dias = (n: number) => ({ inicio: DADOS.inicio, fim: somarDias(DADOS.inicio, n - 1) });
    await assert.rejects(montar().service.pedir(dias(4), DONO), { status: 400, codigo: "PERIODO_CURTO" });
    await montar().service.pedir(dias(5), DONO);
    await montar({ conferencia: { ...LIVRE, tipoContrato: "ESTAGIO" } }).service.pedir(dias(1), DONO);
  });

  it("usuário sem colaborador: 404 ao pedir e ao consultar", async () => {
    const { service } = montar({ trocas: { async criar() { return null; }, async listarDoUsuario() { return null; } } });
    const esperado = { status: 404, codigo: "SEM_COLABORADOR" };
    await assert.rejects(service.pedir(DADOS, DONO), esperado);
    await assert.rejects(service.minhas(DONO), esperado);
  });

  it("quem pediu recebe só o próprio pedido, sem dados de apoio nem quem respondeu", async () => {
    const [minha] = await montar().service.minhas(DONO);
    assert.deepEqual(Object.keys(minha!).sort(), [
      "criadaEm", "dias", "fim", "id", "inicio", "motivoRecusa", "nova", "observacao", "respondidaEm", "status",
    ]);
    assert.equal(minha!.dias, 15);
  });
});

describe("solicitações: cancelar", () => {
  it("só enquanto está aberto; inexistente ou de outra pessoa é 404", async () => {
    await montar().service.cancelar("1", DONO);
    for (const status of ["APROVADA", "RECUSADA", "CANCELADA"] as const) {
      const { service, estado } = montar({ solicitacao: { ...SOLICITACAO, status } });
      await assert.rejects(service.cancelar("1", DONO), { status: 409, codigo: "PEDIDO_ENCERRADO" });
      assert.equal(estado.gravou, false);
    }
    const esperado = { status: 404, codigo: "SOLICITACAO_NAO_ENCONTRADA" };
    const { service, estado } = montar();
    await assert.rejects(service.cancelar("1", RH), esperado);
    assert.equal(estado.gravou, false);
    await assert.rejects(montar({ trocas: { async cancelar() { return null; } } }).service.cancelar("9", DONO), esperado);
  });
});

describe("solicitações: responder", () => {
  it("exige a decisão e, na recusa, o motivo", async () => {
    const { service } = montar({ trocas: { responder: () => assert.fail("não deveria gravar") } });
    for (const dados of [undefined, {}, { aprovada: "sim" }]) {
      await assert.rejects(service.responder("1", dados, RH), { status: 400, message: "Diga se o pedido foi aprovado ou recusado." });
    }
    for (const motivo of [undefined, "", "   "]) {
      await assert.rejects(service.responder("1", { aprovada: false, motivo }, RH), { status: 400, message: "Informe o motivo da recusa." });
    }
  });

  it("ninguém responde ao próprio pedido, nem a um já encerrado", async () => {
    for (const dados of [{ aprovada: true }, { aprovada: false, motivo: "Balanço" }]) {
      const meu = montar();
      await assert.rejects(meu.service.responder("1", dados, DONO), { status: 409, codigo: "PROPRIO_PEDIDO" });
      const encerrado = montar({ solicitacao: { ...SOLICITACAO, status: "CANCELADA" } });
      await assert.rejects(encerrado.service.responder("1", dados, RH), { status: 409, codigo: "PEDIDO_ENCERRADO" });
      assert.deepEqual([meu.estado.gravou, encerrado.estado.gravou], [false, false]);
    }
  });

  it("confere as datas de novo ao aprovar, mas não ao recusar", async () => {
    const ocupado = { conferencia: { ...LIVRE, sobrepoe: true } };
    await assert.rejects(montar(ocupado).service.responder("1", { aprovada: true }, RH), { status: 409, codigo: "AUSENCIA_SOBREPOSTA" });
    await montar(ocupado).service.responder("1", { aprovada: false, motivo: "Datas ocupadas" }, RH);
  });

  it("colaborador inativo: só dá para recusar", async () => {
    const inativo = { solicitacao: { ...SOLICITACAO, colaboradorAtivo: false } };
    await assert.rejects(montar(inativo).service.responder("1", { aprovada: true }, RH), { status: 409, codigo: "COLABORADOR_INATIVO" });
    await montar(inativo).service.responder("1", { aprovada: false, motivo: "Desligamento" }, RH);
  });

  it("pedido inexistente é 404", async () => {
    const { service } = montar({ trocas: { async responder() { return null; } } });
    await assert.rejects(service.responder("9", { aprovada: true }, RH), { status: 404, codigo: "SOLICITACAO_NAO_ENCONTRADA" });
  });
});

describe("solicitações: lista da equipe", () => {
  it("o pedido aberto traz o saldo e os avisos; o encerrado, não", async () => {
    const longo = { ...SOLICITACAO, fim: somarDias(DADOS.inicio, 39) }; // 40 dias
    const [aberta] = await montar({ solicitacao: longo }).service.listar({}, RH);
    assert.deepEqual([aberta!.saldo, aberta!.avisos], [30, ["Passa do saldo: pede 40 dias e tem 30."]]);

    const [aprovada] = await montar({ solicitacao: { ...longo, status: "APROVADA" } }).service.listar({}, RH);
    assert.deepEqual([aprovada!.saldo, aprovada!.avisos], [null, []]);
  });

  it("marca o pedido de quem está olhando e valida o filtro", async () => {
    const { service } = montar();
    assert.equal((await service.listar({ status: "ABERTA" }, RH))[0]!.propria, false);
    assert.equal((await service.listar({}, DONO))[0]!.propria, true);
    await assert.rejects(service.listar({ status: "PENDENTE" }, RH), { status: 400, message: "Status inválido." });
  });
});
