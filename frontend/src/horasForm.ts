import { lerHhmm } from './tempo'

// Validações dos formulários do ponto. Antecipam os erros comuns; a mensagem da API é mostrada na tela

export type Erros<T> = Partial<Record<keyof T, string>>

// ---- Marcação ----
export type CamposMarcacao = { data: string; hora: string }
export function validarMarcacao(c: CamposMarcacao, hoje: string): { erros: Erros<CamposMarcacao>; dados: { data: string; hora: string } } {
  const erros: Erros<CamposMarcacao> = {}
  if (!c.data) erros.data = 'Informe a data.'
  else if (c.data > hoje) erros.data = 'A marcação não pode ser de uma data futura.'
  const minutos = lerHhmm(c.hora)
  if (minutos === null || minutos >= 1440) erros.hora = 'Informe a hora no formato HH:MM, de 00:00 a 23:59.'
  const hora = minutos === null ? '' : `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`
  return { erros, dados: { data: c.data, hora } }
}

// ---- Feriado ----
export type CamposFeriado = { data: string; nome: string }
export function validarFeriado(c: CamposFeriado): { erros: Erros<CamposFeriado>; dados: CamposFeriado } {
  const erros: Erros<CamposFeriado> = {}
  const nome = c.nome.trim()
  if (!c.data) erros.data = 'Informe a data do feriado.'
  if (!nome) erros.nome = 'Informe o nome do feriado.'
  else if (nome.length > 100) erros.nome = 'O nome deve ter no máximo 100 caracteres.'
  return { erros, dados: { data: c.data, nome } }
}

// ---- Horário ----
export const DIAS_DO_HORARIO = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'] as const
export type DiaDoHorario = (typeof DIAS_DO_HORARIO)[number]
// Nomes dos dias na tela. A tabela de horários mostra as 3 primeiras letras (Dom, Seg... Sáb)
export const NOMES_DOS_DIAS: Record<DiaDoHorario, string> = {
  domingo: 'Domingo', segunda: 'Segunda', terca: 'Terça', quarta: 'Quarta', quinta: 'Quinta', sexta: 'Sexta', sabado: 'Sábado',
}
export type CamposHorario = { nome: string } & Record<DiaDoHorario, string> // cada dia em HH:MM; vazio ou 0 = folga
export type DadosHorario = { nome: string } & Record<DiaDoHorario, number>

export const HORARIO_VAZIO: CamposHorario = { nome: '', domingo: '', segunda: '', terca: '', quarta: '', quinta: '', sexta: '', sabado: '' }

export function validarHorario(c: CamposHorario): { erros: Erros<CamposHorario>; dados: DadosHorario } {
  const erros: Erros<CamposHorario> = {}
  const nome = c.nome.trim()
  if (!nome) erros.nome = 'Informe o nome do horário.'
  else if (nome.length > 100) erros.nome = 'O nome deve ter no máximo 100 caracteres.'

  const dados = { nome } as DadosHorario
  for (const dia of DIAS_DO_HORARIO) {
    const texto = c[dia].trim()
    const minutos = texto === '' ? 0 : lerHhmm(texto)
    if (minutos === null) erros[dia] = 'Informe a jornada no formato HH:MM, até 24:00.'
    dados[dia] = minutos ?? 0
  }
  if (Object.keys(erros).length === 0 && DIAS_DO_HORARIO.every((d) => dados[d] === 0)) {
    erros.segunda = 'O horário precisa ter ao menos um dia de trabalho.'
  }
  return { erros, dados }
}

// Para a edição: minutos viram "08:30"; folga fica em branco
export const camposDoHorario = (h: DadosHorario): CamposHorario => {
  const c = { nome: h.nome } as CamposHorario
  for (const dia of DIAS_DO_HORARIO) {
    const m = h[dia]
    c[dia] = m === 0 ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  }
  return c
}

// ---- Ajuste do banco de horas ----
export type CamposAjuste = { data: string; sinal: 'credito' | 'debito'; tempo: string; tipo: 'AJUSTE' | 'SALDO_INICIAL'; motivo: string }
export type DadosAjuste = { data: string; minutos: number; tipo: CamposAjuste['tipo']; motivo: string }

export function validarAjuste(c: CamposAjuste, hoje: string): { erros: Erros<CamposAjuste>; dados: DadosAjuste } {
  const erros: Erros<CamposAjuste> = {}
  const motivo = c.motivo.trim()
  if (!c.data) erros.data = 'Informe a data.'
  else if (c.data > hoje) erros.data = 'O lançamento não pode ser de uma data futura.'
  const minutos = lerHhmm(c.tempo)
  if (minutos === null || minutos === 0) erros.tempo = 'Informe o tempo no formato HH:MM, até 24:00.'
  if (motivo.length < 3) erros.motivo = 'Informe o motivo (mínimo de 3 caracteres).'
  else if (motivo.length > 200) erros.motivo = 'O motivo deve ter no máximo 200 caracteres.'
  return { erros, dados: { data: c.data, minutos: (minutos ?? 0) * (c.sinal === 'debito' ? -1 : 1), tipo: c.tipo, motivo } }
}
