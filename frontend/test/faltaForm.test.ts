import { expect, test } from 'vitest'
import { camposDe, FALTA_VAZIA, validarFalta } from '../src/faltaForm'

const HOJE = '2026-12-21'

test('converte o que foi preenchido para o formato da API', () => {
  const { erros, dados } = validarFalta({ colaboradorId: '3', data: '2026-12-10', justificada: 'true', motivo: ' Atestado ' }, HOJE)
  expect(erros).toEqual({})
  expect(dados).toEqual({ colaboradorId: 3, data: '2026-12-10', justificada: true, motivo: 'Atestado' })
})

test('aceita falta de hoje, e o motivo em branco vira null', () => {
  const { erros, dados } = validarFalta({ colaboradorId: '3', data: HOJE, justificada: 'false', motivo: ' ' }, HOJE)
  expect(erros).toEqual({})
  expect(dados.justificada).toBe(false)
  expect(dados.motivo).toBeNull()
})

test('aponta os campos fora da regra', () => {
  expect(Object.keys(validarFalta(FALTA_VAZIA, HOJE).erros)).toEqual(['colaboradorId', 'data', 'justificada'])
  const { erros } = validarFalta({ colaboradorId: '3', data: '2026-12-22', justificada: 'false', motivo: 'a'.repeat(501) }, HOJE)
  expect(erros).toEqual({ data: 'A falta não pode ser de uma data futura.', motivo: 'O motivo deve ter no máximo 500 caracteres.' })
})

test('na edição, o motivo que falta aparece em branco e a situação volta como texto', () => {
  const campos = camposDe({ id: 1, colaboradorId: 3, colaboradorNome: 'Ana', data: '2026-12-10', justificada: false, motivo: null })
  expect(campos).toEqual({ colaboradorId: '3', data: '2026-12-10', justificada: 'false', motivo: '' })
})
