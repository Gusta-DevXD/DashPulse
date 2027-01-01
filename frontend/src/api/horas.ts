import { chamarApi } from './api'
import type { DadosHorario } from '../horasForm'

// ---- Espelho e banco de horas (tudo em minutos) ----
export type DiaEspelho = {
  data: string
  marcacoes: string[]
  carga: number
  trabalhado: number
  extras: number
  faltas: number
  saldo: number
  incompleto: boolean // número ímpar de marcações
  semCarga?: 'FERIADO' | 'AUSENCIA' | 'ABONO' | 'ANTES_ADMISSAO' | 'FUTURO'
}
export type Totais = { carga: number; trabalhado: number; extras: number; faltas: number; saldo: number }
export type Espelho = {
  colaborador: { id: number; nome: string }
  horario: { id: number; nome: string }
  de: string
  ate: string
  dias: DiaEspelho[]
  totais: Totais
}
// O mês de um colaborador na lista da equipe. Sem horário: dias vazio e totais null
export type HorasDoColaborador = {
  colaborador: { id: number; nome: string; ativo: boolean }
  horario: { id: number; nome: string } | null
  dias: DiaEspelho[]
  totais: Totais | null
}
export type EspelhoDaEquipe = { mes: string; de: string; ate: string; colaboradores: HorasDoColaborador[] }
export type Banco = {
  colaborador: { id: number; nome: string }
  desde: string
  ate: string
  saldoDias: number
  saldoAjustes: number
  saldo: number
}
export type Ajuste = { id: number; colaboradorId: number; data: string; minutos: number; tipo: 'SALDO_INICIAL' | 'AJUSTE'; motivo: string }

const periodo = (de: string, ate: string) => `de=${de}&ate=${ate}`

export const buscarEspelho = (colaboradorId: number, de: string, ate: string) =>
  chamarApi<Espelho>(`/horas/espelho?colaboradorId=${colaboradorId}&${periodo(de, ate)}`)
export const buscarMeuEspelho = (de: string, ate: string) => chamarApi<Espelho>(`/horas/meu-espelho?${periodo(de, ate)}`)
export const buscarHorasDaEquipe = (mes: string) => chamarApi<EspelhoDaEquipe>(`/horas/equipe?mes=${mes}`)
export const buscarBanco = (colaboradorId: number) => chamarApi<Banco>(`/banco-horas?colaboradorId=${colaboradorId}`)
export const buscarMeuBanco = () => chamarApi<Banco>('/banco-horas/meu')
export const definirInicioDoBanco = (colaboradorId: number, data: string) =>
  chamarApi<null>(`/banco-horas/inicio/${colaboradorId}`, { method: 'PUT', body: JSON.stringify({ data }) })
export const listarAjustes = (colaboradorId: number) => chamarApi<Ajuste[]>(`/banco-horas/ajustes?colaboradorId=${colaboradorId}`)
export const criarAjuste = (colaboradorId: number, dados: Omit<Ajuste, 'id' | 'colaboradorId'>) =>
  chamarApi<Ajuste>('/banco-horas/ajustes', { method: 'POST', body: JSON.stringify({ colaboradorId, ...dados }) })
export const excluirAjuste = (id: number) => chamarApi<null>(`/banco-horas/ajustes/${id}`, { method: 'DELETE' })

// ---- Marcações ----
export type Marcacao = { id: number; colaboradorId: number; colaboradorNome: string; data: string; hora: string; origem: 'MANUAL' | 'RELOGIO' }
export const listarMarcacoes = (colaboradorId: number, de: string, ate: string) =>
  chamarApi<Marcacao[]>(`/marcacoes?colaboradorId=${colaboradorId}&${periodo(de, ate)}`)
export const criarMarcacao = (colaboradorId: number, data: string, hora: string) =>
  chamarApi<Marcacao>('/marcacoes', { method: 'POST', body: JSON.stringify({ colaboradorId, data, hora }) })
export const excluirMarcacao = (id: number) => chamarApi<null>(`/marcacoes/${id}`, { method: 'DELETE' })

// ---- Horários ----
export type Horario = DadosHorario & { id: number; emUso: number }
export const listarHorarios = () => chamarApi<Horario[]>('/horarios')
export const buscarHorario = (id: string) => chamarApi<Horario>(`/horarios/${encodeURIComponent(id)}`)
export const criarHorario = (dados: DadosHorario) => chamarApi<Horario>('/horarios', { method: 'POST', body: JSON.stringify(dados) })
export const editarHorario = (id: string, dados: DadosHorario) =>
  chamarApi<Horario>(`/horarios/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(dados) })
export const excluirHorario = (id: string) => chamarApi<null>(`/horarios/${encodeURIComponent(id)}`, { method: 'DELETE' })
export const ligarHorario = (colaboradorId: number, horarioId: number | null) =>
  chamarApi<null>(`/horarios/colaborador/${colaboradorId}`, { method: 'PUT', body: JSON.stringify({ horarioId }) })

// ---- Feriados ----
export type Feriado = { id: number; data: string; nome: string }
export const listarFeriados = (ano: number) => chamarApi<Feriado[]>(`/feriados?ano=${ano}`)
export const criarFeriado = (dados: { data: string; nome: string }) =>
  chamarApi<Feriado>('/feriados', { method: 'POST', body: JSON.stringify(dados) })
export const excluirFeriado = (id: number) => chamarApi<null>(`/feriados/${id}`, { method: 'DELETE' })
