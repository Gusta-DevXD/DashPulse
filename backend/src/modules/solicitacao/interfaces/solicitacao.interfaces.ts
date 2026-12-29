import type { ArquivoConferido, ArquivoRecebido } from "../../../shared/arquivos/conferir-arquivo.js";
import type { Lancamento, NoPeriodo } from "../../../shared/regras/atestados.js";
import type { ConferenciaAusencia } from "../../../shared/regras/ausencias.js";
import type { PedidoDeFerias } from "../../../shared/regras/solicitacoes.js";
import type { ArquivoAnexo } from "../../anexo/interfaces/anexo.interfaces.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import type { AtestadoInput, PedidoInput, RespostaInput, STATUS_SOLICITACAO, TipoSolicitacao } from "../dto/solicitacao.dto.js";

export type StatusSolicitacao = (typeof STATUS_SOLICITACAO)[number];

// Solicitação como sai do banco, com o que a regra do saldo precisa saber de quem pediu
export interface Solicitacao extends PedidoDeFerias {
  id: number;
  tipo: TipoSolicitacao;
  colaboradorId: number;
  colaboradorNome: string;
  colaboradorAtivo: boolean;
  donoId: number | null; // o usuário de quem pediu
  observacao: string | null;
  status: StatusSolicitacao;
  lancamento: Lancamento | null; // só no atestado aprovado
  arquivo: { nome: string; tamanho: number } | null; // só no atestado; null também depois do cancelamento
  noPeriodo: NoPeriodo | null; // o que já existe nas datas; só no atestado aberto
  criadaEm: Date;
  respondidaPor: string | null; // o nome do colaborador ou, sem ele, o e-mail
  respondidaEm: Date | null;
  motivoRecusa: string | null;
  nova: boolean; // respondida, e quem pediu ainda não viu
}

// O que as duas visões têm em comum
interface Visao extends Pick<
  Solicitacao,
  "id" | "tipo" | "inicio" | "fim" | "observacao" | "status" | "lancamento" | "arquivo" | "criadaEm" | "respondidaEm" | "motivoRecusa"
> {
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
  saldo: number | null; // dias de férias no início pedido; null no estágio, no atestado e nas encerradas
  sugestao: Lancamento | null; // como lançar o atestado aberto
  avisos: string[]; // só nas abertas
}

// O que o repository descobre na transação para o service decidir. Se ele lançar erro, nada é gravado
export interface ConferenciaPedido extends ConferenciaAusencia {
  ativo: boolean;
  tipoContrato: "CLT" | "ESTAGIO";
  outroPedido: boolean; // há outro pedido aberto nessas datas
}
export type ValidarPedido = (conferencia: ConferenciaPedido) => void;
export interface ConferenciaAtestado {
  admissao: string;
  ativo: boolean;
  outroPedido: boolean; // há outro atestado aberto nessas datas
  enviosRecentes: number; // nas últimas 24 horas, inclusive os cancelados
}
export type ValidarAtestado = (conferencia: ConferenciaAtestado) => void;
export type ValidarCancelamento = (solicitacao: Solicitacao) => void;
// "diasDeFalta": quantos dias do atestado viram falta; 0 nas férias
export type ConferenciaResposta = ConferenciaAusencia & { diasDeFalta: number };
// periodo null: é recusa, e as datas não importam
export type ValidarResposta = (solicitacao: Solicitacao, periodo: ConferenciaResposta | null) => void;
// Quem é o dono da solicitação cujo arquivo foi pedido
export type ValidarDownload = (donoId: number | null) => void;

// Acesso ao banco. Quem pede é sempre identificado pelo usuário, nunca por um colaboradorId
export interface ISolicitacaoRepository {
  listar(status: StatusSolicitacao | null): Promise<Solicitacao[]>; // null = todas
  listarDoUsuario(usuarioId: number): Promise<Solicitacao[] | null>; // null = usuário sem colaborador
  criar(dados: PedidoInput, usuarioId: number, validar: ValidarPedido): Promise<Solicitacao | null>; // null = idem
  criarAtestado(dados: AtestadoInput, arquivo: ArquivoConferido, usuarioId: number, validar: ValidarAtestado): Promise<Solicitacao | null>; // null = idem
  baixarArquivo(id: number, usuarioId: number, validar: ValidarDownload): Promise<ArquivoAnexo | null>; // null = não existe ou não tem arquivo
  cancelar(id: number, usuarioId: number, validar: ValidarCancelamento): Promise<Solicitacao | null>; // null = não existe
  responder(id: number, resposta: RespostaInput, usuarioId: number, validar: ValidarResposta): Promise<Solicitacao | null>; // null = não existe
  marcarVistas(usuarioId: number): Promise<void>;
}

// id, dados e filtro são "unknown": vêm da requisição sem validar
export interface ISolicitacaoService {
  listar(filtro: unknown, usuarioId: number): Promise<SolicitacaoDaEquipe[]>;
  minhas(usuarioId: number): Promise<MinhaSolicitacao[]>;
  pedir(dados: unknown, usuarioId: number): Promise<MinhaSolicitacao>;
  enviarAtestado(datas: unknown, arquivo: ArquivoRecebido, usuarioId: number): Promise<MinhaSolicitacao>;
  baixarArquivo(id: unknown, usuario: { id: number; perfil: Perfil }): Promise<ArquivoAnexo>;
  cancelar(id: unknown, usuarioId: number): Promise<MinhaSolicitacao>;
  responder(id: unknown, dados: unknown, usuarioId: number): Promise<SolicitacaoDaEquipe>;
  marcarVistas(usuarioId: number): Promise<void>;
}
