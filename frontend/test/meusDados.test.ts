import { expect, test } from 'vitest'
import type { PeriodoFerias } from '../src/api/meu'
import { textoDoPeriodo } from '../src/meusDados'

const PERIODO: PeriodoFerias = {
  inicio: '2025-03-01',
  fim: '2026-02-28',
  limite: '2027-02-28',
  faltas: 0,
  diasDeDireito: 30,
  diasGozados: 0,
  diasRestantes: 30,
  iniciarAte: '2027-01-30',
  completo: true,
}

test('período completo diz quantos dias faltam e até quando começar', () => {
  expect(textoDoPeriodo(PERIODO, '2026-12-23')).toBe('30 dias a tirar. Comece até 30/01/2027.')
  expect(textoDoPeriodo({ ...PERIODO, diasRestantes: 1, iniciarAte: '2027-02-28' }, '2026-12-23')).toBe('1 dia a tirar. Comece até 28/02/2027.')
})

test('no último dia para começar o prazo ainda não passou', () => {
  expect(textoDoPeriodo(PERIODO, '2027-01-30')).toContain('Comece até 30/01/2027')
  expect(textoDoPeriodo(PERIODO, '2027-01-31')).toBe('30 dias a tirar. O prazo para começar e tirar tudo passou em 30/01/2027: fale com o RH.')
})

test('período ainda em andamento não manda começar', () => {
  expect(textoDoPeriodo({ ...PERIODO, completo: false }, '2026-02-01')).toBe('30 dias, liberados depois de 28/02/2026.')
})

test('diz o que já foi tirado e o que as faltas reduziram', () => {
  expect(textoDoPeriodo({ ...PERIODO, diasGozados: 10, diasRestantes: 20, iniciarAte: '2027-02-09' }, '2026-12-23')).toBe(
    '20 dias a tirar. Comece até 09/02/2027. Já tirou 10.',
  )
  expect(textoDoPeriodo({ ...PERIODO, faltas: 6, diasDeDireito: 24, diasRestantes: 24, iniciarAte: '2027-02-05' }, '2026-12-23')).toBe(
    '24 dias a tirar. Comece até 05/02/2027. As 6 faltas sem justificativa reduziram o direito para 24 dias.',
  )
})
