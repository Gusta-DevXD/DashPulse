import type { DadosFalta, Falta } from './api/faltas'

// O que está no formulário. A data vem do <input type="date">, já em AAAA-MM-DD.
// "justificada" é 'true' ou 'false' (o valor do <select>); vazio é "não escolhido"
export type CamposFalta = { colaboradorId: string; data: string; justificada: string; motivo: string }
export type ErrosFalta = Partial<Record<keyof CamposFalta, string>>

export const FALTA_VAZIA: CamposFalta = { colaboradorId: '', data: '', justificada: '', motivo: '' }

export const camposDe = (falta: Falta): CamposFalta => ({
  colaboradorId: String(falta.colaboradorId),
  data: falta.data,
  justificada: String(falta.justificada),
  motivo: falta.motivo ?? '',
})

// Mesmas regras da API, salvo admissão, falta repetida e dia de férias, que só a API confere.
// "hoje" é AAAA-MM-DD. "dados" só serve quando "erros" está vazio
export function validarFalta(campos: CamposFalta, hoje: string): { erros: ErrosFalta; dados: DadosFalta } {
  const erros: ErrosFalta = {}
  const motivo = campos.motivo.trim()

  if (!campos.colaboradorId) erros.colaboradorId = 'Escolha o colaborador.'
  // No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
  if (!campos.data) erros.data = 'Informe a data da falta.'
  else if (campos.data > hoje) erros.data = 'A falta não pode ser de uma data futura.'
  if (!campos.justificada) erros.justificada = 'Informe se a falta foi justificada.'
  if (motivo.length > 500) erros.motivo = 'O motivo deve ter no máximo 500 caracteres.'

  return {
    erros,
    dados: {
      colaboradorId: Number(campos.colaboradorId),
      data: campos.data,
      justificada: campos.justificada === 'true',
      motivo: motivo || null,
    },
  }
}
