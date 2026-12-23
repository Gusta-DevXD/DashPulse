import type { ConferenciaAusencia } from "../../../shared/regras/ausencias.js";
import type { PedidoDeFerias } from "../../../shared/regras/solicitacoes.js";
import type { PedidoInput, RespostaInput, STATUS_SOLICITACAO } from "../dto/solicitacao.dto.js";

export type StatusSolicitacao = (typeof STATUS_SOLICITACAO)[number];

// Solicitação como sai do banco, com o que a regra do saldo precisa saber de quem pediu
export interface Solicitacao extends PedidoDeFerias {
  id: number;
  colaboradorId: number;
  colaboradorNome: string;
  colaboradorAtivo: boolean;
  donoId: number | null; // o usuário de quem pediu
  observacao: string | null;
  status: StatusSolicitacao;
  criadaEm: Date;
  respondidaPor: string | null; // o nome do colaborador ou, sem ele, o e-mail
  respondidaEm: Date | null;
  motivoRecusa: string | null;
  nova: boolean; // respondida, e quem pediu ainda não viu
}

// O que as duas visões têm em comum
interface Visao extends Pick<Solicitacao, "id" | "inicio" | "fim" | "observacao" | "status" | "criadaEm" | "respondidaEm" | "motivoRecusa"> {
  dias: number;
}

// Para quem pediu
export interface MinhaSolicitacao extends Visao {
  nova: boolean;
}

// Para ADMIN e RH
export interface SolicitacaoDaEquipe extends Visao {
  colaboradorId: number;
  colaboradorNome: string;
  respondidaPor: string | null;
  propria: boolean; // é de quem está olhando: outra pessoa precisa responder
  saldo: number | null; // dias de férias no início pedido; null no estágio e nas encerradas
  avisos: string[]; // só nas abertas
}

// O que o repository descobre na transação para o service decidir. Se ele lançar erro, nada é gravado
export interface ConferenciaPedido extends ConferenciaAusencia {
  ativo: boolean;
  tipoContrato: "CLT" | "ESTAGIO";
  outroPedido: boolean; // há outro pedido aberto nessas datas
}
export type ValidarPedido = (conferencia: ConferenciaPedido) => void;
export type ValidarCancelamento = (solicitacao: Solicitacao) => void;
// periodo null: é recusa, e as datas não importam
export type ValidarResposta = (solicitacao: Solicitacao, periodo: ConferenciaAusencia | null) => void;

// Acesso ao banco. Quem pede é sempre identificado pelo usuário, nunca por um colaboradorId
export interface ISolicitacaoRepository {
  listar(status: StatusSolicitacao | null): Promise<Solicitacao[]>; // null = todas
  listarDoUsuario(usuarioId: number): Promise<Solicitacao[] | null>; // null = usuário sem colaborador
  criar(dados: PedidoInput, usuarioId: number, validar: ValidarPedido): Promise<Solicitacao | null>; // null = idem
  cancelar(id: number, usuarioId: number, validar: ValidarCancelamento): Promise<Solicitacao | null>; // null = não existe
  responder(id: number, resposta: RespostaInput, usuarioId: number, validar: ValidarResposta): Promise<Solicitacao | null>; // null = não existe
  marcarVistas(usuarioId: number): Promise<void>;
}

// id, dados e filtro são "unknown": vêm da requisição sem validar
export interface ISolicitacaoService {
  listar(filtro: unknown, usuarioId: number): Promise<SolicitacaoDaEquipe[]>;
  minhas(usuarioId: number): Promise<MinhaSolicitacao[]>;
  pedir(dados: unknown, usuarioId: number): Promise<MinhaSolicitacao>;
  cancelar(id: unknown, usuarioId: number): Promise<MinhaSolicitacao>;
  responder(id: unknown, dados: unknown, usuarioId: number): Promise<SolicitacaoDaEquipe>;
  marcarVistas(usuarioId: number): Promise<void>;
}
