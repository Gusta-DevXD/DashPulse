import { expect, test } from 'vitest'
import { camposDe, CARGO_VAZIO, validarCargo } from '../src/cargoForm'

test('converte o que foi digitado para o formato da API', () => {
  const { erros, dados } = validarCargo({ nome: ' Analista ', descricao: '', salario: '3.500,50', carga: '40' })
  expect(erros).toEqual({})
  expect(dados).toEqual({ nome: 'Analista', descricao: '', salarioReferencia: 3500.5, cargaHorariaSemanal: 40 })
})

test('aponta os campos vazios ou fora da regra', () => {
  expect(Object.keys(validarCargo(CARGO_VAZIO).erros)).toEqual(['nome', 'salario', 'carga'])
  const { erros } = validarCargo({ nome: 'a'.repeat(101), descricao: 'a'.repeat(501), salario: '0', carga: '45' })
  expect(Object.keys(erros)).toEqual(['nome', 'descricao', 'salario', 'carga'])
})

test('na edição, o salário aparece com vírgula', () => {
  const campos = camposDe({ id: 1, nome: 'Analista', descricao: null, salarioReferencia: '3500.00', cargaHorariaSemanal: 40 })
  expect(campos).toEqual({ nome: 'Analista', descricao: '', salario: '3500,00', carga: '40' })
})
