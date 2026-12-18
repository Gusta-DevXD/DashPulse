import { expect, test } from 'vitest'
import { validarSenha } from '../src/senhaForm'

const campos = (novaSenha: string, confirmacao = novaSenha, senhaAtual?: string) => ({
  novaSenha,
  confirmacao,
  ...(senhaAtual === undefined ? {} : { senhaAtual }),
})

test('aceita senha de 8 caracteres repetida', () => {
  expect(validarSenha(campos('12345678'))).toEqual({})
})

test('recusa senha curta, longa demais em bytes ou diferente na repetição', () => {
  expect(validarSenha(campos('1234567')).novaSenha).toMatch('8 caracteres')
  expect(validarSenha(campos('á'.repeat(37))).novaSenha).toMatch('longa')
  expect(validarSenha(campos('12345678', '12345679')).confirmacao).toBeDefined()
})

test('na troca, pede a atual e uma diferente', () => {
  expect(validarSenha(campos('12345678', '12345678', '')).senhaAtual).toBeDefined()
  expect(validarSenha(campos('12345678', '12345678', '12345678')).novaSenha).toMatch('diferente')
})
