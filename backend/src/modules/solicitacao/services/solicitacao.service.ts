import type { z } from "zod";
import { conferirArquivo, type ArquivoRecebido } from "../../../shared/arquivos/conferir-arquivo.js";
import { AppError } from "../../../shared/errors/app-error.js";
import { avisosDoAtestado, sugerirLancamento } from "../../../shared/regras/atestados.js";
import { exigirPeriodoLivre } from "../../../shared/regras/ausencias.js";
import { diasEntre, hojeNoBrasil } from "../../../shared/regras/datas.js";
import { avaliarPedido, MINIMO_DE_DIAS } from "../../../shared/regras/solicitacoes.js";
import { IdSchema } from "../../../shared/validation/id.js";
import type { ArquivoAnexo } from "../../anexo/interfaces/anexo.interfaces.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import {
  AtestadoSchema, FiltroSolicitacaoSchema, PedidoSchema, RespostaSchema, type AtestadoInput, type PedidoInput, type RespostaInput,
} from "../dto/solicitacao.dto.js";
import type {
  ISolicitacaoRepository, ISolicitacaoService, MinhaSolicitacao, Solicitacao, SolicitacaoDaEquipe,
  ValidarAtestado, ValidarCancelamento, ValidarPedido, ValidarResposta,
} from "../interfaces/solicitacao.interfaces.js";

// Por pessoa, em 24 horas. O arquivo cancelado continua guardado: sem limite, encheria o banco
const MAXIMO_DE_ENVIOS = 5;

// Regras dos pedidos de férias e dos atestados (RF43): cada um só pede e cancela o que é seu,
// e ninguém responde ao próprio pedido
export class SolicitacaoService implements ISolicitacaoService {
  // Depende só da interface, não do SQL
  constructor(private readonly solicitacaoRepository: ISolicitacaoRepository) {}

  async listar(filtro: unknown, usuarioId: number): Promise<SolicitacaoDaEquipe[]> {
    const { status } = this.validar(FiltroSolicitacaoSchema, filtro);
    const solicitacoes = await this.solicitacaoRepository.listar(status ?? null);
    return solicitacoes.map((s) => this.paraEquipe(s, usuarioId));
  }

  async minhas(usuarioId: number): Promise<MinhaSolicitacao[]> {
    const solicitacoes = await this.solicitacaoRepository.listarDoUsuario(usuarioId);
    if (!solicitacoes) throw this.semColaborador();
    return solicitacoes.map((s) => this.paraQuemPediu(s));
  }

  async pedir(dados: unknown, usuarioId: number): Promise<MinhaSolicitacao> {
    const pedido = this.validar(PedidoSchema, dados);
    const solicitacao = await this.solicitacaoRepository.criar(pedido, usuarioId, this.regrasDoPedido(pedido));
    if (!solicitacao) throw this.semColaborador();
    return this.paraQuemPediu(solicitacao);
  }

  async enviarAtestado(datas: unknown, arquivo: ArquivoRecebido, usuarioId: number): Promise<MinhaSolicitacao> {
    const periodo = this.validar(AtestadoSchema, datas);
    const conferido = await conferirArquivo(arquivo);
    const solicitacao = await this.solicitacaoRepository.criarAtestado(periodo, conferido, usuarioId, this.regrasDoAtestado(periodo));
    if (!solicitacao) throw this.semColaborador();
    return this.paraQuemPediu(solicitacao);
  }

  // A própria pessoa, ADMIN e RH. Para os outros, a solicitação é como se não existisse
  async baixarArquivo(id: unknown, { id: usuarioId, perfil }: { id: number; perfil: Perfil }): Promise<ArquivoAnexo> {
    const equipe = perfil === "ADMIN" || perfil === "RH";
    const arquivo = await this.solicitacaoRepository.baixarArquivo(this.validar(IdSchema, id), usuarioId, (donoId) => {
      if (!equipe && donoId !== usuarioId) throw this.semArquivo();
    });
    if (!arquivo) throw this.semArquivo();
    return arquivo;
  }

  async cancelar(id: unknown, usuarioId: number): Promise<MinhaSolicitacao> {
    const solicitacao = await this.solicitacaoRepository.cancelar(
      this.validar(IdSchema, id), usuarioId, this.regrasDoCancelamento(usuarioId),
    );
    if (!solicitacao) throw this.naoEncontrada();
    return this.paraQuemPediu(solicitacao);
  }

  async responder(id: unknown, dados: unknown, usuarioId: number): Promise<SolicitacaoDaEquipe> {
    const solicitacaoId = this.validar(IdSchema, id);
    const resposta = this.validar(RespostaSchema, dados);
    const solicitacao = await this.solicitacaoRepository.responder(
      solicitacaoId, resposta, usuarioId, this.regrasDaResposta(usuarioId, resposta),
    );
    if (!solicitacao) throw this.naoEncontrada();
    return this.paraEquipe(solicitacao, usuarioId);
  }

  marcarVistas(usuarioId: number): Promise<void> {
    return this.solicitacaoRepository.marcarVistas(usuarioId);
  }

  // O repository chama estas funções dentro da transação, com os registros travados

  private regrasDoPedido({ inicio, fim }: PedidoInput): ValidarPedido {
    return ({ ativo, tipoContrato, outroPedido, ...periodo }) => {
      if (!ativo) throw new AppError(409, "COLABORADOR_INATIVO", "Seu cadastro está inativo. Fale com o RH.");
      exigirPeriodoLivre(inicio, periodo);
      if (outroPedido) throw new AppError(409, "PEDIDO_SOBREPOSTO", "Já existe um pedido aberto nessas datas.");
      if (tipoContrato === "CLT" && diasEntre(inicio, fim) < MINIMO_DE_DIAS) {
        throw new AppError(400, "PERIODO_CURTO", `Peça pelo menos ${MINIMO_DE_DIAS} dias de férias.`);
      }
    };
  }

  // Falta, férias ou afastamento nas datas não barram o envio: quem resolve é o RH, na resposta
  private regrasDoAtestado({ inicio }: AtestadoInput): ValidarAtestado {
    return ({ admissao, ativo, outroPedido, enviosRecentes }) => {
      if (!ativo) throw new AppError(409, "COLABORADOR_INATIVO", "Seu cadastro está inativo. Fale com o RH.");
      if (inicio < admissao) throw new AppError(400, "ANTES_DA_ADMISSAO", "O atestado não pode começar antes da admissão.");
      if (outroPedido) throw new AppError(409, "PEDIDO_SOBREPOSTO", "Já existe um atestado seu aguardando resposta nessas datas.");
      if (enviosRecentes >= MAXIMO_DE_ENVIOS) {
        throw new AppError(429, "LIMITE_DE_ENVIOS", `Você já enviou ${MAXIMO_DE_ENVIOS} atestados em 24 horas. Tente amanhã ou fale com o RH.`);
      }
    };
  }

  private regrasDoCancelamento(autorId: number): ValidarCancelamento {
    return (solicitacao) => {
      if (solicitacao.donoId !== autorId) throw this.naoEncontrada(); // de outra pessoa: como se não existisse
      this.exigirAberta(solicitacao);
    };
  }

  // Confere o período de novo: algo pode ter sido lançado depois do pedido
  private regrasDaResposta(autorId: number, resposta: RespostaInput): ValidarResposta {
    return (solicitacao, periodo) => {
      if (solicitacao.donoId === autorId) {
        throw new AppError(409, "PROPRIO_PEDIDO", "Outra pessoa precisa responder ao seu pedido.");
      }
      this.exigirAberta(solicitacao);
      if (!periodo || !resposta.aprovada) return; // recusa
      if (!solicitacao.colaboradorAtivo) {
        throw new AppError(409, "COLABORADOR_INATIVO", "Esse colaborador está inativo: só é possível recusar o pedido.");
      }
      if (solicitacao.tipo === "FERIAS") {
        if (resposta.lancamento) throw new AppError(400, "LANCAMENTO_INVALIDO", "O tipo de lançamento só vale para atestado.");
        return exigirPeriodoLivre(solicitacao.inicio, periodo);
      }

      if (!resposta.lancamento) throw new AppError(400, "LANCAMENTO_OBRIGATORIO", "Escolha como lançar: faltas ou afastamento.");
      // A falta que já existe não impede: ela é justificada ou retirada
      exigirPeriodoLivre(solicitacao.inicio, { ...periodo, temFalta: false });
      if (resposta.lancamento === "FALTAS" && periodo.diasDeFalta === 0 && !periodo.temFalta) {
        throw new AppError(409, "SEM_DIA_DE_TRABALHO", "Não há dia de trabalho nessas datas: lance como afastamento ou recuse.");
      }
    };
  }

  private exigirAberta({ status }: Solicitacao): void {
    if (status !== "ABERTA") throw new AppError(409, "PEDIDO_ENCERRADO", "Esse pedido já foi respondido ou cancelado.");
  }

  // Cada visão escolhe os campos: um campo novo no banco não aparece sozinho na resposta
  private comum({ id, tipo, inicio, fim, observacao, status, lancamento, arquivo, criadaEm, respondidaEm, motivoRecusa }: Solicitacao) {
    return {
      id, tipo, inicio, fim, dias: diasEntre(inicio, fim), observacao, status, lancamento, arquivo, criadaEm, respondidaEm, motivoRecusa,
    };
  }

  private paraQuemPediu(solicitacao: Solicitacao): MinhaSolicitacao {
    return { ...this.comum(solicitacao), nova: solicitacao.nova };
  }

  private paraEquipe(solicitacao: Solicitacao, usuarioId: number): SolicitacaoDaEquipe {
    const { colaboradorId, colaboradorNome, respondidaPor, donoId } = solicitacao;
    return {
      ...this.comum(solicitacao), colaboradorId, colaboradorNome, respondidaPor, propria: donoId === usuarioId, ...this.avaliar(solicitacao),
    };
  }

  // O que ajuda a responder. Nas encerradas não há o que avaliar
  private avaliar(s: Solicitacao): Pick<SolicitacaoDaEquipe, "saldo" | "sugestao" | "avisos"> {
    if (s.status !== "ABERTA") return { saldo: null, sugestao: null, avisos: [] };
    if (s.tipo === "FERIAS") return { sugestao: null, ...avaliarPedido(s, hojeNoBrasil()) };
    return {
      saldo: null,
      sugestao: sugerirLancamento(s.inicio, s.fim),
      avisos: s.noPeriodo ? avisosDoAtestado(s.inicio, hojeNoBrasil(s.criadaEm), s.noPeriodo) : [],
    };
  }

  // Valida com qualquer schema e responde 400 com a mensagem do primeiro problema
  private validar<T extends z.ZodType>(schema: T, valor: unknown): z.infer<T> {
    const resultado = schema.safeParse(valor);
    if (!resultado.success) {
      throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    }
    return resultado.data;
  }

  private semColaborador(): AppError {
    return new AppError(404, "SEM_COLABORADOR", "Seu usuário não está ligado a um colaborador.");
  }

  private semArquivo(): AppError {
    return new AppError(404, "ARQUIVO_NAO_ENCONTRADO", "Arquivo não encontrado.");
  }

  private naoEncontrada(): AppError {
    return new AppError(404, "SOLICITACAO_NAO_ENCONTRADA", "Solicitação não encontrada.");
  }
}
