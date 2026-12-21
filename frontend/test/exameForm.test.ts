import { expect, test } from 'vitest'
import { camposDe, EXAME_VAZIO, validarExame } from '../src/exameForm'
import { hojeLocal } from '../src/formato'

const HOJE = '2026-12-21'

test('converte o que foi preenchido para o formato da API', () => {
  const campos = { colaboradorId: '3', tipo: 'PERIODICO', dataRealizacao: '2026-01-10', dataVencimento: '2027-01-10', observacao: ' Clínica ' }
  const { erros, dados } = validarExame(campos, HOJE)
  expect(erros).toEqual({})
  expect(dados).toEqual({ colaboradorId: 3, tipo: 'PERIODICO', dataRealizacao: '2026-01-10', dataVencimento: '2027-01-10', observacao: 'Clínica' })
})

test('datas e observação em branco viram null', () => {
  const { erros, dados } = validarExame({ ...EXAME_VAZIO, colaboradorId: '1', tipo: 'ADMISSIONAL' }, HOJE)
  expect(erros).toEqual({})
  expect(dados).toMatchObject({ dataRealizacao: null, dataVencimento: null, observacao: null })
})

test('aponta os campos fora da regra', () => {
  expect(Object.keys(validarExame(EXAME_VAZIO, HOJE).erros)).toEqual(['colaboradorId', 'tipo'])
  const { erros } = validarExame(
    { colaboradorId: '1', tipo: 'PERIODICO', dataRealizacao: '2026-12-22', dataVencimento: '2026-12-22', observacao: 'a'.repeat(501) },
    HOJE,
  )
  expect(Object.keys(erros)).toEqual(['dataRealizacao', 'dataVencimento', 'observacao'])
})

test('na edição, o que falta aparece em branco', () => {
  const campos = camposDe({
    id: 1, colaboradorId: 3, colaboradorNome: 'Ana', tipo: 'DEMISSIONAL',
    dataRealizacao: '2026-05-02', dataVencimento: null, observacao: null, status: 'REALIZADO',
  })
  expect(campos).toEqual({ colaboradorId: '3', tipo: 'DEMISSIONAL', dataRealizacao: '2026-05-02', dataVencimento: '', observacao: '' })
})

test('hoje sai pela data local, em AAAA-MM-DD', () => {
  expect(hojeLocal(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
})
