import { chamarApi } from './api'

export type Cargo = {
  id: number
  nome: string
  descricao: string | null
  salarioReferencia?: string // texto ("3500.00"); o GESTOR não recebe
  cargaHorariaSemanal: number
}

export const listarCargos = () => chamarApi<Cargo[]>('/cargos')
