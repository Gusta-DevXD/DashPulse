import { expect, test } from 'vitest'
import { situacaoDe, USUARIO_VAZIO, validarUsuario } from '../src/usuarioForm'

test('pede e-mail e perfil', () => {
  expect(Object.keys(validarUsuario(USUARIO_VAZIO).erros)).toEqual(['email', 'perfil'])
})

test('normaliza o e-mail e envia o vínculo como número ou null', () => {
  const { erros, dados } = validarUsuario({ email: ' Ana@Empresa.com ', perfil: 'RH', colaboradorId: '3' })
  expect(erros).toEqual({})
  expect(dados).toEqual({ email: 'ana@empresa.com', perfil: 'RH', colaboradorId: 3 })
  expect(validarUsuario({ email: 'a@b.com', perfil: 'RH', colaboradorId: '' }).dados.colaboradorId).toBeNull()
})

test('a situação mostra o convite pendente só de quem está ativo', () => {
  expect(situacaoDe({ ativo: true, convitePendente: true })).toBe('Convite pendente')
  expect(situacaoDe({ ativo: true, convitePendente: false })).toBe('Ativo')
  expect(situacaoDe({ ativo: false, convitePendente: true })).toBe('Inativo')
})
