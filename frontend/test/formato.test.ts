import { expect, test } from 'vitest'
import { data, dinheiro, lerDinheiro, quandoVence, tamanhoDeArquivo } from '../src/formato'

test('mostra o dinheiro em reais', () => {
  // O Intl separa o "R$" com um espaço que não quebra a linha
  expect(dinheiro('3500.00').replace(/\s/g, ' ')).toBe('R$ 3.500,00')
})

test('lê o dinheiro digitado, sem adivinhar quando há dúvida', () => {
  expect(['3500', '3500,5', '3.500,50', 'R$ 1.200,00'].map(lerDinheiro)).toEqual([3500, 3500.5, 3500.5, 1200])
  expect(['', '0', '-1', '35.00', '3,500.00', '100000000', 'abc'].map(lerDinheiro)).toEqual(Array(7).fill(null))
})

test('tamanho de arquivo em KB ou MB', () => {
  expect(tamanhoDeArquivo(500)).toBe('1 KB')
  expect(tamanhoDeArquivo(1536)).toBe('2 KB')
  expect(tamanhoDeArquivo(1.5 * 1024 * 1024)).toBe('1,5 MB')
  expect(tamanhoDeArquivo(3 * 1024 * 1024)).toBe('3 MB')
})

test('mostra a data no formato brasileiro', () => {
  expect(data('2026-03-01')).toBe('01/03/2026')
})

test('diz quando vence, com singular e plural', () => {
  expect([0, 1, 3, -1, -2].map(quandoVence)).toEqual(['vence hoje', 'vence em 1 dia', 'vence em 3 dias', 'venceu há 1 dia', 'venceu há 2 dias'])
})
