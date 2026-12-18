import { expect, test } from 'vitest'
import { dinheiro } from './formato'

test('mostra o dinheiro em reais', () => {
  // O Intl separa o "R$" com um espaço que não quebra a linha
  expect(dinheiro('3500.00').replace(/\s/g, ' ')).toBe('R$ 3.500,00')
})
