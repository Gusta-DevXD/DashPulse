import { baixarDaApi, chamarApi, enviarParaApi } from './api'

export type StatusSolicitacao = 'ABERTA' | 'APROVADA' | 'RECUSADA' | 'CANCELADA'
export type TipoSolicitacao = 'FERIAS' | 'ATESTADO'
// Como o atestado aprovado entra no sistema
export type Lancamento = 'FALTAS' | 'AFASTAMENTO'

// O que as duas visões têm em comum
type Solicitacao = {
  id: number
  tipo: TipoSolicitacao
  inicio: string // AAAA-MM-DD
  fim: string // último dia fora do trabalho
  dias: number // contados pela API, com o primeiro e o último
  observacao: string | null // só nas férias
  status: StatusSolicitacao
  lancamento: Lancamento | null // só no atestado aprovado
  arquivo: { nome: string; tamanho: number } | null // só no atestado; null também depois do cancelamento
  criadaEm: string // ISO, como respondidaEm
  respondidaEm: string | null
  motivoRecusa: string | null
}

// Para quem pediu. "nova": respondida, e a pessoa ainda não viu
export type MinhaSolicitacao = Solicitacao & { nova: boolean }

// Para ADMIN e RH
export type SolicitacaoDaEquipe = Solicitacao & {
  colaboradorId: number
  colaboradorNome: string
  respondidaPor: string | null
  propria: boolean // é de quem está olhando: outra pessoa precisa responder
  saldo: number | null // dias de férias no início pedido; null no estágio, no atestado e nas encerradas
  sugestao: Lancamento | null // como lançar o atestado aberto
  avisos: string[] // só nas abertas
}

// O que se envia. Sem colaboradorId: a API usa sempre o do usuário logado
export type DadosPedido = { inicio: string; fim: string; observacao: string | null }
// "lancamento" é obrigatório no atestado e recusado nas férias
export type Resposta = { aprovada: true; lancamento?: Lancamento } | { aprovada: false; motivo: string }

// Nomes como aparecem na tela
export const NOMES_TIPO: Record<TipoSolicitacao, string> = { FERIAS: 'Férias', ATESTADO: 'Atestado' }
export const NOMES_LANCAMENTO: Record<Lancamento, string> = { FALTAS: 'Faltas justificadas', AFASTAMENTO: 'Afastamento' }
export const NOMES_STATUS: Record<StatusSolicitacao, string> = {
  ABERTA: 'Aguardando resposta',
  APROVADA: 'Aprovada',
  RECUSADA: 'Recusada',
  CANCELADA: 'Cancelada',
}

export const listarMinhasSolicitacoes = () => chamarApi<MinhaSolicitacao[]>('/solicitacoes/minhas')
export const pedirFerias = (dados: DadosPedido) =>
  chamarApi<MinhaSolicitacao>('/solicitacoes', { method: 'POST', body: JSON.stringify(dados) })
// As datas vão no endereço porque o corpo é o arquivo
export const enviarAtestado = (datas: { inicio: string; fim: string }, arquivo: File, formato: string) =>
  enviarParaApi<MinhaSolicitacao>(`/solicitacoes/atestados?${new URLSearchParams(datas)}`, arquivo, formato)
export const cancelarSolicitacao = (id: number) =>
  chamarApi<MinhaSolicitacao>(`/solicitacoes/${id}/cancelamento`, { method: 'PATCH' })
export const marcarSolicitacoesVistas = () => chamarApi<null>('/solicitacoes/minhas/vistas', { method: 'PATCH' })

// A própria pessoa, ADMIN e RH
export const baixarArquivoDaSolicitacao = (id: number) => baixarDaApi(`/solicitacoes/${id}/arquivo`)

// Só ADMIN e RH
export const listarSolicitacoes = (status: StatusSolicitacao | '') =>
  chamarApi<SolicitacaoDaEquipe[]>(`/solicitacoes${status && `?status=${status}`}`)
export const responderSolicitacao = (id: number, resposta: Resposta) =>
  chamarApi<SolicitacaoDaEquipe>(`/solicitacoes/${id}/resposta`, { method: 'PATCH', body: JSON.stringify(resposta) })
