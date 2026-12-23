import { chamarApi } from './api'

export type Pessoa = { id: number; nome: string }

export type Evento = {
  id: number
  titulo: string
  data: string // AAAA-MM-DD
  horaInicio: string // HH:MM
  horaFim: string
  local: string | null
  descricao: string | null
  criadoPor: Pessoa
  participantes: Pessoa[]
}

// O que se envia para criar ou editar
export type DadosEvento = Omit<Evento, 'id' | 'criadoPor' | 'participantes'> & { participantes: number[] }

// O id vem do endereço da página: codificado, não escapa da rota
const rota = (id: string) => `/eventos/${encodeURIComponent(id)}`

export const listarEventos = (mes: string) => chamarApi<Evento[]>(`/eventos?mes=${encodeURIComponent(mes)}`)
export const listarConvidaveis = () => chamarApi<Pessoa[]>('/eventos/convidaveis')
export const buscarEvento = (id: string) => chamarApi<Evento>(rota(id))
export const criarEvento = (dados: DadosEvento) => chamarApi<Evento>('/eventos', { method: 'POST', body: JSON.stringify(dados) })
export const editarEvento = (id: string, dados: DadosEvento) =>
  chamarApi<Evento>(rota(id), { method: 'PUT', body: JSON.stringify(dados) })
export const excluirEvento = (id: string) => chamarApi<null>(rota(id), { method: 'DELETE' })
