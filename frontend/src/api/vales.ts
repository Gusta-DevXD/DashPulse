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

// Uma linha da prévia ou do mês fechado
export type ItemDoMes = {
  id: number | null // null na prévia
  valeId: number
  colaboradorId: number
  nome: string
  cpf: string
  tipoNome: string
  base: BaseVale
  valor: string
  dias: number | null // null no MENSAL; no DIARIO, falta digitar (sem horário)
  faltas: number
  ajuste: string
  ajusteMotivo: string | null
  total: string | null // null: os dias ainda não foram digitados
  pagoEm: string | null
}

export type MesDeVales = {
  id: number | null // null: prévia, ainda não fechado
  mes: string // AAAA-MM
  faltasDe: string
  faltasAte: string
  fechadoEm: string | null
  fechadoPor: string | null
  impedimento: string | null // na prévia, por que o mês não pode ser fechado
  podeReabrir: boolean
  itens: ItemDoMes[]
}

// O total vai junto: a API recalcula e recusa se for outro
export type ItemParaFechar = { valeId: number; total: number; dias?: number; ajuste?: number; ajusteMotivo?: string }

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
export const buscarMes = (mes: string) => chamarApi<MesDeVales>(`/fechamentos-vale?${new URLSearchParams({ mes })}`)
export const fecharMes = (mes: string, itens: ItemParaFechar[]) =>
  chamarApi<MesDeVales>('/fechamentos-vale', { method: 'POST', body: JSON.stringify({ mes, itens }) })
export const reabrirMes = (id: number) => chamarApi<null>(`/fechamentos-vale/${id}`, { method: 'DELETE' })
// pagoEm null desfaz a marcação
export const marcarPagamento = (id: number, itens: number[], pagoEm: string | null) =>
  chamarApi<MesDeVales>(`/fechamentos-vale/${id}/pagamento`, { method: 'PATCH', body: JSON.stringify({ itens, pagoEm }) })
export const listarHistoricoVales = (colaboradorId: string) =>
  chamarApi<ItemHistorico[]>(`/fechamentos-vale/historico?${doColaborador(colaboradorId)}`)
