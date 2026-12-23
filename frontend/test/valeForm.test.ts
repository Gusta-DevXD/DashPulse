import { expect, test } from 'vitest'
import { camposDoTipo, camposDoVale, TIPO_VAZIO, VALE_VAZIO, validarTipoVale, validarVale } from '../src/valeForm'

test('o tipo de vale é convertido para o formato da API', () => {
  const { erros, dados } = validarTipoVale({ ...TIPO_VAZIO, nome: ' Transporte ', valor: '11,50' })
  expect(erros).toEqual({})
  expect(dados).toEqual({ nome: 'Transporte', base: 'DIARIO', valorPadrao: 11.5, descontaFaltas: true, ativo: true })
  expect(camposDoTipo({ id: 1, ...dados, valorPadrao: '11.50' }).valor).toBe('11,50')
})

test('o tipo de vale aponta nome e valor fora da regra', () => {
  expect(Object.keys(validarTipoVale(TIPO_VAZIO).erros)).toEqual(['nome', 'valor'])
  expect(Object.keys(validarTipoVale({ ...TIPO_VAZIO, nome: 'a'.repeat(101), valor: '100.000,00' }).erros)).toEqual(['nome', 'valor'])
})

test('o vale sem fim vai com null, e volta vazio para o campo', () => {
  const { erros, dados } = validarVale({ tipoId: '2', valor: '11', inicio: '2027-01-01', fim: '' })
  expect(erros).toEqual({})
  expect(dados).toEqual({ tipoId: 2, valor: 11, inicio: '2027-01-01', fim: null })
  const vale = { id: 1, colaboradorId: 1, tipoNome: 'VT', base: 'DIARIO' as const, fechado: false, ...dados, valor: '11.00' }
  expect(camposDoVale(vale)).toEqual({ tipoId: '2', valor: '11,00', inicio: '2027-01-01', fim: '' })
})

test('o vale aponta o que falta e o fim antes do início; um dia só é aceito', () => {
  expect(Object.keys(validarVale(VALE_VAZIO).erros)).toEqual(['tipoId', 'valor', 'inicio'])
  const campos = { tipoId: '2', valor: '11', inicio: '2027-01-02', fim: '2027-01-01' }
  expect(Object.keys(validarVale(campos).erros)).toEqual(['fim'])
  expect(validarVale({ ...campos, fim: '2027-01-02' }).erros).toEqual({})
})
