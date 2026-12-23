import { chamarApi } from './api'

export type Cargo = {
  id: number
  nome: string
  descricao: string | null
  salarioReferencia?: string // texto ("3500.00"); o GESTOR não recebe
  cargaHorariaSemanal: number
}

// O que se envia para criar ou editar
export type DadosCargo = { nome: string; descricao: string; salarioReferencia: number; cargaHorariaSemanal: number }

export type Mudanca = {
  campo: 'nome' | 'descricao' | 'salarioReferencia' | 'cargaHorariaSemanal'
  de: string | number | null
  para: string | number | null
}
// mudancas null: a auditoria antiga não guardou o valor anterior
export type EntradaHistorico = { quando: string; autor: string; acao: 'CRIAR' | 'EDITAR'; mudancas: Mudanca[] | null }

// O id vem do endereço da página: codificado, não escapa da rota
const rota = (id: string) => `/cargos/${encodeURIComponent(id)}`

export const listarCargos = () => chamarApi<Cargo[]>('/cargos')
export const buscarCargo = (id: string) => chamarApi<Cargo>(rota(id))
export const criarCargo = (dados: DadosCargo) => chamarApi<Cargo>('/cargos', { method: 'POST', body: JSON.stringify(dados) })
export const editarCargo = (id: string, dados: DadosCargo) => chamarApi<Cargo>(rota(id), { method: 'PUT', body: JSON.stringify(dados) })
export const excluirCargo = (id: string) => chamarApi<null>(rota(id), { method: 'DELETE' })
export const listarHistorico = (id: string) => chamarApi<EntradaHistorico[]>(`${rota(id)}/historico`)
