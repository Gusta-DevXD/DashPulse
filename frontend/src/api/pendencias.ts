import { chamarApi } from './api'

export type TipoPendencia = 'EXAME' | 'EXPERIENCIA' | 'FERIAS' | 'ESTAGIO'

export type Pendencia = {
  colaboradorId: number
  colaboradorNome: string
  tipo: TipoPendencia
  descricao: string
  vencimento: string // AAAA-MM-DD
  situacao: 'VENCIDO' | 'PROXIMO'
  dias: number // de hoje até o vencimento; negativo se já passou
}

// Nomes como aparecem na tela
export const NOMES_PENDENCIAS: Record<TipoPendencia, string> = {
  EXAME: 'Exame',
  EXPERIENCIA: 'Experiência',
  FERIAS: 'Férias',
  ESTAGIO: 'Estágio',
}

export const listarPendencias = (dias: number) => chamarApi<Pendencia[]>(`/pendencias?dias=${dias}`)
