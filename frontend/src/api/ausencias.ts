import { chamarApi } from './api'

export type TipoAusencia = 'FERIAS' | 'AFASTAMENTO'

export type Ausencia = {
  id: number
  colaboradorId: number
  colaboradorNome: string
  tipo: TipoAusencia
  inicio: string // AAAA-MM-DD
  fim: string // último dia fora do trabalho
  motivo?: string | null // o GESTOR não recebe
  dias: number // contados pela API, com o primeiro e o último
}

// O que se envia para criar ou editar
export type DadosAusencia = { colaboradorId: number; tipo: TipoAusencia; inicio: string; fim: string; motivo: string | null }

// Nomes como aparecem na tela
export const NOMES_TIPOS: Record<TipoAusencia, string> = { FERIAS: 'Férias', AFASTAMENTO: 'Afastamento' }

// O id vem do endereço da página: codificado, não escapa da rota
const rota = (id: string) => `/ausencias/${encodeURIComponent(id)}`

export const listarAusencias = (consulta: URLSearchParams) => chamarApi<Ausencia[]>(`/ausencias?${consulta}`)
export const buscarAusencia = (id: string) => chamarApi<Ausencia>(rota(id))
export const criarAusencia = (dados: DadosAusencia) => chamarApi<Ausencia>('/ausencias', { method: 'POST', body: JSON.stringify(dados) })
export const editarAusencia = (id: string, dados: DadosAusencia) =>
  chamarApi<Ausencia>(rota(id), { method: 'PUT', body: JSON.stringify(dados) })
export const excluirAusencia = (id: string) => chamarApi<null>(rota(id), { method: 'DELETE' })
