import { chamarApi } from './api'

export type Colaborador = {
  id: number
  nome: string
  dataAdmissao: string // AAAA-MM-DD
  dataFim: string | null
  tipoContrato: 'CLT' | 'ESTAGIO'
  ativo: boolean
  cargoId: number
  // O GESTOR não recebe os quatro abaixo
  cpf?: string
  email?: string | null
  telefone?: string | null
  salario?: string
}

export type PaginaColaboradores = { itens: Colaborador[]; pagina: number; porPagina: number; total: number }

export const listarColaboradores = (consulta: URLSearchParams) => chamarApi<PaginaColaboradores>(`/colaboradores?${consulta}`)
