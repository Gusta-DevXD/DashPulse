import { expect, test } from 'vitest'
import { AUSENCIA_VAZIA, camposDe, validarAusencia } from '../src/ausenciaForm'

test('converte o que foi preenchido para o formato da API', () => {
  const { erros, dados } = validarAusencia({ colaboradorId: '3', tipo: 'FERIAS', inicio: '2026-07-01', fim: '2026-07-10', motivo: ' Viagem ' })
  expect(erros).toEqual({})
  expect(dados).toEqual({ colaboradorId: 3, tipo: 'FERIAS', inicio: '2026-07-01', fim: '2026-07-10', motivo: 'Viagem' })
})

test('aceita um dia só, e o motivo em branco vira null', () => {
  const { erros, dados } = validarAusencia({ colaboradorId: '3', tipo: 'AFASTAMENTO', inicio: '2026-07-01', fim: '2026-07-01', motivo: ' ' })
  expect(erros).toEqual({})
  expect(dados.motivo).toBeNull()
})

test('aponta os campos fora da regra', () => {
  expect(Object.keys(validarAusencia(AUSENCIA_VAZIA).erros)).toEqual(['colaboradorId', 'tipo', 'inicio', 'fim'])
  const { erros } = validarAusencia({ colaboradorId: '3', tipo: 'FERIAS', inicio: '2026-07-10', fim: '2026-07-01', motivo: 'a'.repeat(501) })
  expect(erros).toEqual({ fim: 'O fim não pode ser antes do início.', motivo: 'O motivo deve ter no máximo 500 caracteres.' })
})

test('na edição, o motivo que falta aparece em branco', () => {
  const campos = camposDe({
    id: 1, colaboradorId: 3, colaboradorNome: 'Ana', tipo: 'FERIAS', inicio: '2026-07-01', fim: '2026-07-10', motivo: null, dias: 10,
  })
  expect(campos).toEqual({ colaboradorId: '3', tipo: 'FERIAS', inicio: '2026-07-01', fim: '2026-07-10', motivo: '' })
})
