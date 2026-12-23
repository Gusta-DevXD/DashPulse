import { chamarApi } from './api'

export type BaseVale = 'DIARIO' | 'MENSAL'

export type TipoVale = {
  id: number
  nome: string
  base: BaseVale
  valorPadrao: string // texto ("11.00")
  descontaFaltas: boolean
  ativo: boolean
}
export type DadosTipoVale = { nome: string; base: BaseVale; valorPadrao: number; descontaFaltas: boolean; ativo: boolean }

export type Vale = {
  id: number
  colaboradorId: number
  tipoId: number
  tipoNome: string
  base: BaseVale
  valor: string
  inicio: string // AAAA-MM-DD
  fim: string | null
  fechado: boolean // já entrou num mês fechado: só o fim pode mudar
}
export type DadosVale = { valor: number; inicio: string; fim: string | null }

// Um vale num mês fechado
export type ItemHistorico = {
  id: number
  mes: string // AAAA-MM
  tipoNome: string
  base: BaseVale
  valor: string
  dias: number | null
  faltas: number
  ajuste: string
  ajusteMotivo: string | null
  total: string
  pagoEm: string | null
}

// O id vem do endereço da página: codificado, não escapa da rota
const rotaTipo = (id: string) => `/tipos-vale/${encodeURIComponent(id)}`
const doColaborador = (id: string) => new URLSearchParams({ colaboradorId: id })

export const listarTiposVale = () => chamarApi<TipoVale[]>('/tipos-vale')
export const buscarTipoVale = (id: string) => chamarApi<TipoVale>(rotaTipo(id))
export const criarTipoVale = (dados: DadosTipoVale) => chamarApi<TipoVale>('/tipos-vale', { method: 'POST', body: JSON.stringify(dados) })
export const editarTipoVale = (id: string, dados: DadosTipoVale) => chamarApi<TipoVale>(rotaTipo(id), { method: 'PUT', body: JSON.stringify(dados) })
export const excluirTipoVale = (id: string) => chamarApi<null>(rotaTipo(id), { method: 'DELETE' })

export const listarVales = (colaboradorId: string) => chamarApi<Vale[]>(`/vales?${doColaborador(colaboradorId)}`)
export const criarVale = (dados: DadosVale & { colaboradorId: number; tipoId: number }) =>
  chamarApi<Vale>('/vales', { method: 'POST', body: JSON.stringify(dados) })
export const editarVale = (id: number, dados: DadosVale) => chamarApi<Vale>(`/vales/${id}`, { method: 'PUT', body: JSON.stringify(dados) })
export const excluirVale = (id: number) => chamarApi<null>(`/vales/${id}`, { method: 'DELETE' })
export const listarHistoricoVales = (colaboradorId: string) =>
  chamarApi<ItemHistorico[]>(`/fechamentos-vale/historico?${doColaborador(colaboradorId)}`)
