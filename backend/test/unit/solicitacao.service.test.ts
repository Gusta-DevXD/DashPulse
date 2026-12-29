import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  ConferenciaAtestado, ConferenciaPedido, ConferenciaResposta, ISolicitacaoRepository, Solicitacao,
} from "../../src/modules/solicitacao/interfaces/solicitacao.interfaces.js";
import { SolicitacaoService } from "../../src/modules/solicitacao/services/solicitacao.service.js";
import { hojeNoBrasil, somarAnos, somarDias } from "../../src/shared/regras/datas.js";

// Datas relativas a hoje, para o teste não envelhecer
const HOJE = hojeNoBrasil();
const DADOS = { inicio: somarDias(HOJE, 60), fim: somarDias(HOJE, 74) }; // 15 dias
const DONO = 7; // o usuário que pediu
const RH = 1;

const SOLICITACAO: Solicitacao = {
  id: 1, tipo: "FERIAS", lancamento: null, arquivo: null, noPeriodo: null, colaboradorId: 3, colaboradorNome: "Ana Souza", donoId: DONO, colaboradorAtivo: true,
  ...DADOS, observacao: null, status: "ABERTA", criadaEm: new Date(),
  respondidaPor: null, respondidaEm: null, motivoRecusa: null, nova: false,
  admissao: somarDias(HOJE, -400), tipoContrato: "CLT", ferias: [], faltas: [],
};
const PERIODO_LIVRE = { admissao: SOLICITACAO.admissao, sobrepoe: false, temFalta: false };
const LIVRE: ConferenciaPedido = { ...PERIODO_LIVRE, ativo: true, tipoContrato: "CLT", outroPedido: false };
const ENVIO_LIVRE: ConferenciaAtestado = { admissao: SOLICITACAO.admissao, ativo: true, outroPedido: false, enviosRecentes: 0 };

// Um atestado de 3 dias, enviado hoje, que começou anteontem
const DATAS = { inicio: somarDias(HOJE, -2), fim: HOJE };
const ATESTADO: Solicitacao = {
  ...SOLICITACAO, ...DATAS, tipo: "ATESTADO", arquivo: { nome: "atestado.pdf", tamanho: 14 },
  noPeriodo: { faltas: 0, diasComPonto: 0, ausencia: false },
};
const PDF = { corpo: Buffer.from("%PDF-1.7 teste") as unknown, formato: "application/pdf", nome: "atestado.pdf" };

// Repository falso: o banco "encontra" a conferência e o pedido passados.
// "gravou" diz se a gravação passou pelas regras do service
function montar({ conferencia = LIVRE, envio = ENVIO_LIVRE, diasDeFalta = 0, solicitacao = SOLICITACAO, trocas = {} }: {
  conferencia?: ConferenciaPedido; envio?: ConferenciaAtestado; diasDeFalta?: number; solicitacao?: Solicitacao; trocas?: Partial<ISolicitacaoRepository>;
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
    async criarAtestado(_dados, _arquivo, _usuarioId, validar) {
      validar(envio);
      return gravar();
    },
    async baixarArquivo(_id, _usuarioId, validar) {
      validar(solicitacao.donoId);
      return { nomeArquivo: "atestado.pdf", formato: "application/pdf", conteudo: Buffer.from("%PDF-") };
    },
    async cancelar(_id, _usuarioId, validar) {
      validar(solicitacao);
      return gravar();
    },
    async responder(_id, resposta, _usuarioId, validar) {
      const periodo: ConferenciaResposta = { ...conferencia, diasDeFalta };
      validar(solicitacao, resposta.aprovada ? periodo : null);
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
      "arquivo", "criadaEm", "dias", "fim", "id", "inicio", "lancamento", "motivoRecusa", "nova", "observacao", "respondidaEm", "status", "tipo",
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

describe("atestados: enviar", () => {
  it("recusa datas e arquivo inválidos sem ir ao banco", async () => {
    const { service } = montar({ trocas: { criarAtestado: () => assert.fail("não deveria gravar") } });
    const casos = [
      [{ fim: HOJE }, "Informe o primeiro dia do atestado no formato AAAA-MM-DD."],
      [{ inicio: somarDias(HOJE, 1), fim: somarDias(HOJE, 2) }, "O atestado não pode começar depois de hoje."],
      [{ inicio: somarDias(HOJE, -91), fim: HOJE }, "O atestado começou há mais de 90 dias. Fale com o RH."],
      [{ inicio: HOJE, fim: somarDias(HOJE, -1) }, "O último dia não pode ser antes do primeiro."],
      [{ inicio: HOJE, fim: somarDias(HOJE, 180) }, "O atestado pode ter até 180 dias. Fale com o RH."],
    ] as const;
    for (const [datas, message] of casos) {
      await assert.rejects(service.enviarAtestado(datas, PDF, DONO), { status: 400, codigo: "VALIDACAO_INVALIDA", message });
    }
    await assert.rejects(service.enviarAtestado(DATAS, { ...PDF, corpo: Buffer.alloc(0) }, DONO), { status: 400, codigo: "ARQUIVO_VAZIO" });
    await assert.rejects(service.enviarAtestado(DATAS, { ...PDF, nome: "atestado.html" }, DONO), { status: 415, codigo: "FORMATO_INVALIDO" });
  });

  it("aceita os limites: 90 dias atrás e 180 dias de duração", async () => {
    const { service, estado } = montar({ solicitacao: ATESTADO });
    await service.enviarAtestado({ inicio: somarDias(HOJE, -90), fim: somarDias(HOJE, 89) }, PDF, DONO);
    assert.equal(estado.gravou, true);
  });

  it("recusa o que o banco mostrou ser impossível, sem gravar", async () => {
    const casos = [
      [{ ativo: false }, { status: 409, codigo: "COLABORADOR_INATIVO" }],
      [{ admissao: HOJE }, { status: 400, codigo: "ANTES_DA_ADMISSAO" }],
      [{ outroPedido: true }, { status: 409, codigo: "PEDIDO_SOBREPOSTO" }],
      [{ enviosRecentes: 5 }, { status: 429, codigo: "LIMITE_DE_ENVIOS" }],
    ] as const;
    for (const [troca, esperado] of casos) {
      const { service, estado } = montar({ solicitacao: ATESTADO, envio: { ...ENVIO_LIVRE, ...troca } });
      await assert.rejects(service.enviarAtestado(DATAS, PDF, DONO), esperado);
      assert.equal(estado.gravou, false, esperado.codigo);
    }
    await montar({ solicitacao: ATESTADO, envio: { ...ENVIO_LIVRE, enviosRecentes: 4 } }).service.enviarAtestado(DATAS, PDF, DONO);
  });
});

describe("atestados: responder e baixar", () => {
  const aprovar = (lancamento?: string) => ({ aprovada: true, ...(lancamento ? { lancamento } : {}) });

  it("a aprovação diz como lançar; nas férias, esse campo é recusado", async () => {
    const atestado = montar({ solicitacao: ATESTADO, diasDeFalta: 3 });
    await assert.rejects(atestado.service.responder("1", aprovar(), RH), { status: 400, codigo: "LANCAMENTO_OBRIGATORIO" });
    await assert.rejects(atestado.service.responder("1", aprovar("FERIAS"), RH), { status: 400, message: "Escolha faltas ou afastamento." });
    await assert.rejects(montar().service.responder("1", aprovar("FALTAS"), RH), { status: 400, codigo: "LANCAMENTO_INVALIDO" });
    assert.equal(atestado.estado.gravou, false);
    for (const lancamento of ["FALTAS", "AFASTAMENTO"]) await atestado.service.responder("1", aprovar(lancamento), RH);
  });

  it("falta nas datas não impede; férias ou afastamento, sim", async () => {
    for (const lancamento of ["FALTAS", "AFASTAMENTO"]) {
      const comFalta = montar({ solicitacao: ATESTADO, conferencia: { ...LIVRE, temFalta: true } });
      await comFalta.service.responder("1", aprovar(lancamento), RH);
      const ocupado = montar({ solicitacao: ATESTADO, diasDeFalta: 3, conferencia: { ...LIVRE, sobrepoe: true } });
      await assert.rejects(ocupado.service.responder("1", aprovar(lancamento), RH), { status: 409, codigo: "AUSENCIA_SOBREPOSTA" });
      assert.equal(ocupado.estado.gravou, false);
    }
  });

  it("sem dia de trabalho nas datas, só cabe afastamento", async () => {
    const { service } = montar({ solicitacao: ATESTADO });
    await assert.rejects(service.responder("1", aprovar("FALTAS"), RH), { status: 409, codigo: "SEM_DIA_DE_TRABALHO" });
    await service.responder("1", aprovar("AFASTAMENTO"), RH);
  });

  it("ninguém responde ao próprio atestado; o de quem foi desativado só pode ser recusado", async () => {
    const { service } = montar({ solicitacao: { ...ATESTADO, colaboradorAtivo: false }, diasDeFalta: 3 });
    await assert.rejects(service.responder("1", aprovar("FALTAS"), DONO), { status: 409, codigo: "PROPRIO_PEDIDO" });
    await assert.rejects(service.responder("1", aprovar("FALTAS"), RH), { status: 409, codigo: "COLABORADOR_INATIVO" });
    await service.responder("1", { aprovada: false, motivo: "Ilegível" }, RH);
  });

  it("a equipe vê a sugestão e os avisos só enquanto está aberto, e nunca o saldo de férias", async () => {
    const noPeriodo = { faltas: 1, diasComPonto: 0, ausencia: false };
    const [aberto] = await montar({ solicitacao: { ...ATESTADO, noPeriodo } }).service.listar({}, RH);
    assert.deepEqual([aberto!.saldo, aberto!.sugestao, aberto!.avisos.length], [null, "FALTAS", 2]); // atraso e falta
    const [fechado] = await montar({ solicitacao: { ...ATESTADO, status: "APROVADA", lancamento: "FALTAS" } }).service.listar({}, RH);
    assert.deepEqual([fechado!.sugestao, fechado!.avisos, fechado!.lancamento], [null, [], "FALTAS"]);
  });

  it("baixam o arquivo a própria pessoa, ADMIN e RH; para os outros, ele não existe", async () => {
    const { service } = montar({ solicitacao: ATESTADO });
    const casos = [[DONO, "FUNCIONARIO"], [RH, "ADMIN"], [RH, "RH"]] as const;
    for (const [id, perfil] of casos) assert.equal((await service.baixarArquivo("1", { id, perfil })).nomeArquivo, "atestado.pdf");
    for (const perfil of ["GESTOR", "FINANCEIRO", "FUNCIONARIO"] as const) {
      await assert.rejects(service.baixarArquivo("1", { id: 99, perfil }), { status: 404, codigo: "ARQUIVO_NAO_ENCONTRADO" });
    }
  });
});
