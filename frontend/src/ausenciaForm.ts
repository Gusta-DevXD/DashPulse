import type { Ausencia, DadosAusencia, TipoAusencia } from './api/ausencias'

// O que está no formulário. As datas vêm do <input type="date">, já em AAAA-MM-DD
export type CamposAusencia = { colaboradorId: string; tipo: string; inicio: string; fim: string; motivo: string }
export type ErrosAusencia = Partial<Record<keyof CamposAusencia, string>>

export const AUSENCIA_VAZIA: CamposAusencia = { colaboradorId: '', tipo: '', inicio: '', fim: '', motivo: '' }

export const camposDe = (ausencia: Ausencia): CamposAusencia => ({
  colaboradorId: String(ausencia.colaboradorId),
  tipo: ausencia.tipo,
  inicio: ausencia.inicio,
  fim: ausencia.fim,
  motivo: ausencia.motivo ?? '',
})

// Mesmas regras da API, salvo admissão e sobreposição, que só a API confere.
// "dados" só serve quando "erros" está vazio
export function validarAusencia(campos: CamposAusencia): { erros: ErrosAusencia; dados: DadosAusencia } {
  const erros: ErrosAusencia = {}
  const motivo = campos.motivo.trim()

  if (!campos.colaboradorId) erros.colaboradorId = 'Escolha o colaborador.'
  if (!campos.tipo) erros.tipo = 'Escolha se são férias ou afastamento.'
  if (!campos.inicio) erros.inicio = 'Informe a data de início.'
  // No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
  if (!campos.fim) erros.fim = 'Informe a data de fim.'
  else if (campos.inicio && campos.fim < campos.inicio) erros.fim = 'O fim não pode ser antes do início.'
  if (motivo.length > 500) erros.motivo = 'O motivo deve ter no máximo 500 caracteres.'

  return {
    erros,
    dados: {
      colaboradorId: Number(campos.colaboradorId),
      tipo: campos.tipo as TipoAusencia,
      inicio: campos.inicio,
      fim: campos.fim,
      motivo: motivo || null,
    },
  }
}
