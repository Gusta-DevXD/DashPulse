import { chamarApi } from './api'

export type Falta = {
  id: number
  colaboradorId: number
  colaboradorNome: string
  data: string // AAAA-MM-DD
  justificada: boolean // atestado ou abono: não reduz as férias
  motivo?: string | null // o GESTOR não recebe
}

// O que se envia para criar ou editar
export type DadosFalta = { colaboradorId: number; data: string; justificada: boolean; motivo: string | null }

// O id vem do endereço da página: codificado, não escapa da rota
const rota = (id: string) => `/faltas/${encodeURIComponent(id)}`

export const listarFaltas = (consulta: URLSearchParams) => chamarApi<Falta[]>(`/faltas?${consulta}`)
export const buscarFalta = (id: string) => chamarApi<Falta>(rota(id))
export const criarFalta = (dados: DadosFalta) => chamarApi<Falta>('/faltas', { method: 'POST', body: JSON.stringify(dados) })
export const editarFalta = (id: string, dados: DadosFalta) =>
  chamarApi<Falta>(rota(id), { method: 'PUT', body: JSON.stringify(dados) })
export const excluirFalta = (id: string) => chamarApi<null>(rota(id), { method: 'DELETE' })
