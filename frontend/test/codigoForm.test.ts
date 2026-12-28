import { expect, test } from 'vitest'
import { limparCodigo, validarCodigo } from '../src/codigoForm'

test('o código colado fica só com os 6 números, sem perder o zero da frente', () => {
  expect(limparCodigo(' 012 345 ')).toBe('012345')
  expect(limparCodigo('12a3-4567')).toBe('123456')
})

test('avisa se o código está vazio ou incompleto', () => {
  expect(validarCodigo('')).toBe('Informe o código.')
  expect(validarCodigo('12345')).toBe('O código tem 6 números.')
  expect(validarCodigo('012345')).toBeUndefined()
})
