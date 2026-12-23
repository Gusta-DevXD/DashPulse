import { chamarApi } from './api'

export type StatusSolicitacao = 'ABERTA' | 'APROVADA' | 'RECUSADA' | 'CANCELADA'

// O que as duas visões têm em comum
type Solicitacao = {
  id: number
  inicio: string // AAAA-MM-DD
  fim: string // último dia fora do trabalho
  dias: number // contados pela API, com o primeiro e o último
  observacao: string | null
  status: StatusSolicitacao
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
  saldo: number | null // dias de férias no início pedido; null no estágio e nas encerradas
  avisos: string[] // só nas abertas
}

// O que se envia. Sem colaboradorId: a API usa sempre o do usuário logado
export type DadosPedido = { inicio: string; fim: string; observacao: string | null }
export type Resposta = { aprovada: true } | { aprovada: false; motivo: string }

// Nomes como aparecem na tela
export const NOMES_STATUS: Record<StatusSolicitacao, string> = {
  ABERTA: 'Aguardando resposta',
  APROVADA: 'Aprovada',
  RECUSADA: 'Recusada',
  CANCELADA: 'Cancelada',
}

export const listarMinhasSolicitacoes = () => chamarApi<MinhaSolicitacao[]>('/solicitacoes/minhas')
export const pedirFerias = (dados: DadosPedido) =>
  chamarApi<MinhaSolicitacao>('/solicitacoes', { method: 'POST', body: JSON.stringify(dados) })
export const cancelarSolicitacao = (id: number) =>
  chamarApi<MinhaSolicitacao>(`/solicitacoes/${id}/cancelamento`, { method: 'PATCH' })
export const marcarSolicitacoesVistas = () => chamarApi<null>('/solicitacoes/minhas/vistas', { method: 'PATCH' })

// Só ADMIN e RH
export const listarSolicitacoes = (status: StatusSolicitacao | '') =>
  chamarApi<SolicitacaoDaEquipe[]>(`/solicitacoes${status && `?status=${status}`}`)
export const responderSolicitacao = (id: number, resposta: Resposta) =>
  chamarApi<SolicitacaoDaEquipe>(`/solicitacoes/${id}/resposta`, { method: 'PATCH', body: JSON.stringify(resposta) })
