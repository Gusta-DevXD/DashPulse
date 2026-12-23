import { expect, test } from 'vitest'
import { textosDe } from '../src/historicoCargo'

const base = { quando: '2026-12-23T14:10:00.000Z', autor: 'rh@empresa.com' }

test('escreve cada mudança do cargo', () => {
  const textos = textosDe({
    ...base,
    acao: 'EDITAR',
    mudancas: [
      { campo: 'nome', de: 'Assistente', para: 'Analista' },
      { campo: 'descricao', de: null, para: 'RH' },
      { campo: 'salarioReferencia', de: '3200.00', para: '3500.00' },
      { campo: 'cargaHorariaSemanal', de: 40, para: 44 },
    ],
  })
  // O Intl separa o "R$" com um espaço que não quebra a linha
  expect(textos.map((texto) => texto.replace(/\s/g, ' '))).toEqual([
    'Nome: de Assistente para Analista',
    'Descrição alterada',
    'Salário: de R$ 3.200,00 para R$ 3.500,00',
    'Carga: de 40 h para 44 h',
  ])
})

test('criação e edição sem detalhes', () => {
  expect(textosDe({ ...base, acao: 'CRIAR', mudancas: [] })).toEqual(['Cargo criado'])
  expect(textosDe({ ...base, acao: 'EDITAR', mudancas: null })).toEqual(['Alterado (sem detalhes)'])
})
