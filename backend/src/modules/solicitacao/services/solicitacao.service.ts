import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { exigirPeriodoLivre } from "../../../shared/regras/ausencias.js";
import { diasEntre, hojeNoBrasil } from "../../../shared/regras/datas.js";
import { avaliarPedido, MINIMO_DE_DIAS } from "../../../shared/regras/solicitacoes.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { FiltroSolicitacaoSchema, PedidoSchema, RespostaSchema, type PedidoInput } from "../dto/solicitacao.dto.js";
import type {
  ISolicitacaoRepository, ISolicitacaoService, MinhaSolicitacao, Solicitacao, SolicitacaoDaEquipe,
  ValidarCancelamento, ValidarPedido, ValidarResposta,
} from "../interfaces/solicitacao.interfaces.js";

// Regras dos pedidos de férias (RF43): cada um só pede e cancela o que é seu,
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
      solicitacaoId, resposta, usuarioId, this.regrasDaResposta(usuarioId),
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

  private regrasDoCancelamento(autorId: number): ValidarCancelamento {
    return (solicitacao) => {
      if (solicitacao.donoId !== autorId) throw this.naoEncontrada(); // de outra pessoa: como se não existisse
      this.exigirAberta(solicitacao);
    };
  }

  // Confere o período de novo: algo pode ter sido lançado depois do pedido
  private regrasDaResposta(autorId: number): ValidarResposta {
    return (solicitacao, periodo) => {
      if (solicitacao.donoId === autorId) {
        throw new AppError(409, "PROPRIO_PEDIDO", "Outra pessoa precisa responder ao seu pedido.");
      }
      this.exigirAberta(solicitacao);
      if (!periodo) return; // recusa
      if (!solicitacao.colaboradorAtivo) {
        throw new AppError(409, "COLABORADOR_INATIVO", "Esse colaborador está inativo: só é possível recusar o pedido.");
      }
      exigirPeriodoLivre(solicitacao.inicio, periodo);
    };
  }

  private exigirAberta({ status }: Solicitacao): void {
    if (status !== "ABERTA") throw new AppError(409, "PEDIDO_ENCERRADO", "Esse pedido já foi respondido ou cancelado.");
  }

  // Cada visão escolhe os campos: um campo novo no banco não aparece sozinho na resposta
  private comum({ id, inicio, fim, observacao, status, criadaEm, respondidaEm, motivoRecusa }: Solicitacao) {
    return { id, inicio, fim, dias: diasEntre(inicio, fim), observacao, status, criadaEm, respondidaEm, motivoRecusa };
  }

  private paraQuemPediu(solicitacao: Solicitacao): MinhaSolicitacao {
    return { ...this.comum(solicitacao), nova: solicitacao.nova };
  }

  private paraEquipe(solicitacao: Solicitacao, usuarioId: number): SolicitacaoDaEquipe {
    const { colaboradorId, colaboradorNome, respondidaPor, donoId, status } = solicitacao;
    const avaliacao = status === "ABERTA" ? avaliarPedido(solicitacao, hojeNoBrasil()) : { saldo: null, avisos: [] };
    return { ...this.comum(solicitacao), colaboradorId, colaboradorNome, respondidaPor, propria: donoId === usuarioId, ...avaliacao };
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

  private naoEncontrada(): AppError {
    return new AppError(404, "SOLICITACAO_NAO_ENCONTRADA", "Solicitação não encontrada.");
  }
}
