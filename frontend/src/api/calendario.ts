import { chamarApi } from './api'

export type TipoItem = 'FERIADO' | 'REUNIAO' | 'FERIAS' | 'AFASTAMENTO' | 'EXAME'

// Um item do mês, como a API manda. "fim" é inclusive; uma ausência pode passar do mês.
// O que o perfil não pode ver nem chega (o motivo só vem para ADMIN e RH)
export type ItemCalendario = {
  tipo: TipoItem
  inicio: string // AAAA-MM-DD
  fim: string
  titulo: string
  colaboradorNome?: string
  motivo?: string | null
  eventoId?: number
  horaInicio?: string
  horaFim?: string
  local?: string | null
}

// Nomes como aparecem na tela
export const NOMES_ITENS: Record<TipoItem, string> = {
  FERIADO: 'Feriado',
  REUNIAO: 'Reunião',
  FERIAS: 'Férias',
  AFASTAMENTO: 'Afastamento',
  EXAME: 'Vencimento de exame',
}

export const listarCalendario = (mes: string) => chamarApi<ItemCalendario[]>(`/calendario?mes=${encodeURIComponent(mes)}`)
