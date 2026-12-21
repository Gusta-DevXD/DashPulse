import { chamarApi } from './api'

export type TipoExame = 'ADMISSIONAL' | 'PERIODICO' | 'RETORNO_TRABALHO' | 'MUDANCA_FUNCAO' | 'DEMISSIONAL'
export type StatusExame = 'PENDENTE' | 'REALIZADO' | 'VENCIDO'

export type Exame = {
  id: number
  colaboradorId: number
  colaboradorNome: string
  tipo: TipoExame
  dataRealizacao: string | null // AAAA-MM-DD; vazia: ainda por fazer
  dataVencimento: string | null
  observacao: string | null
  status: StatusExame // calculado pela API
}

// O que se envia para criar ou editar
export type DadosExame = Omit<Exame, 'id' | 'colaboradorNome' | 'status'>

// Nomes como aparecem na tela
export const NOMES_TIPOS: Record<TipoExame, string> = {
  ADMISSIONAL: 'Admissional',
  PERIODICO: 'Periódico',
  RETORNO_TRABALHO: 'Retorno ao trabalho',
  MUDANCA_FUNCAO: 'Mudança de função',
  DEMISSIONAL: 'Demissional',
}
export const NOMES_STATUS: Record<StatusExame, string> = { PENDENTE: 'Pendente', REALIZADO: 'Realizado', VENCIDO: 'Vencido' }

// O id vem do endereço da página: codificado, não escapa da rota
const rota = (id: string) => `/exames/${encodeURIComponent(id)}`

export const listarExames = (consulta: URLSearchParams) => chamarApi<Exame[]>(`/exames?${consulta}`)
export const buscarExame = (id: string) => chamarApi<Exame>(rota(id))
export const criarExame = (dados: DadosExame) => chamarApi<Exame>('/exames', { method: 'POST', body: JSON.stringify(dados) })
export const editarExame = (id: string, dados: DadosExame) => chamarApi<Exame>(rota(id), { method: 'PUT', body: JSON.stringify(dados) })
export const excluirExame = (id: string) => chamarApi<null>(rota(id), { method: 'DELETE' })
