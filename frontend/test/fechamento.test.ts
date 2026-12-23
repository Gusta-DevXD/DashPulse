import { expect, test } from 'vitest'
import type { ItemDoMes } from '../src/api/vales'
import { contaDoItem, csvDoMes, itemParaFechar, lerAjuste, linhaDaPrevia, NADA } from '../src/fechamento'

const item = (troca: Partial<ItemDoMes> = {}): ItemDoMes => ({
  id: null, valeId: 1, colaboradorId: 1, nome: 'Ana Souza', cpf: '01234567890', tipoNome: 'Transporte', base: 'DIARIO',
  valor: '11.00', dias: 20, faltas: 2, ajuste: '0.00', ajusteMotivo: null, total: '198.00', pagoEm: null, ...troca,
})
const linha = (troca: Partial<ItemDoMes> = {}, digitado = {}) => linhaDaPrevia(item(troca), { ...NADA, ...digitado }, 31)

test('o ajuste aceita sinal e vírgula; vazio e zero não ajustam', () => {
  expect(['', '0', '-0,00', '10', '+10', '-5,50', '−5,5', '1.234,56'].map(lerAjuste)).toEqual([0, 0, 0, 1000, 1000, -550, -550, 123456])
  expect(['abc', '5.50', '--5', '100.000,00', '1,234'].map(lerAjuste)).toEqual([null, null, null, null, null])
})

test('a linha soma o ajuste aos dias menos as faltas', () => {
  expect(linha().total).toBe(19800)
  expect(linha({}, { ajuste: '-5,50', motivo: ' Pago a mais ' })).toMatchObject({ total: 19250, motivo: 'Pago a mais', erros: {} })
  expect(linha({ faltas: 25 }).total).toBe(0) // mais faltas que dias não vira dívida
  expect(linha({}, { ajuste: '-999', motivo: 'x' }).total).toBe(0)
  expect(linha({ base: 'MENSAL', valor: '250.00', dias: null, faltas: 0 }).total).toBe(25000)
})

test('ajuste sem motivo ou ilegível é apontado', () => {
  expect(linha({}, { ajuste: '1' }).erros).toEqual({ motivo: 'Informe o motivo do ajuste.' })
  expect(Object.keys(linha({}, { ajuste: 'um' }).erros)).toEqual(['ajuste'])
})

test('sem horário, os dias são digitados, até o tamanho do mês', () => {
  expect(linha({ dias: null })).toMatchObject({ digitaDias: true, total: null, erros: { dias: 'Informe os dias.' } })
  for (const dias of ['32', '-1', '1,5']) expect(linha({ dias: null }, { dias }).total).toBeNull()
  expect(linha({ dias: null }, { dias: '10' })).toMatchObject({ dias: 10, total: 8800, erros: {} })
})

test('o pedido de fechamento leva só o que a API precisa', () => {
  expect(itemParaFechar(item(), linha())).toEqual({ valeId: 1, total: 198 })
  expect(itemParaFechar(item({ dias: null }), linha({ dias: null }, { dias: '10', ajuste: '0,10', motivo: 'Troco' }))).toEqual(
    { valeId: 1, total: 88.1, dias: 10, ajuste: 0.1, ajusteMotivo: 'Troco' },
  )
})

test('a conta do item explica o total', () => {
  expect(contaDoItem(item({ dias: 1, faltas: 0 }))).toMatch(/^R\$\s11,00 por dia, 1 dia$/)
  expect(contaDoItem(item({ ajuste: '-5.50', ajusteMotivo: 'Pago a mais' }))).toMatch(/20 dias, 2 faltas, ajuste de -R\$\s5,50: Pago a mais$/)
})

test('o CSV sai com vírgula decimal, CPF formatado e a data do pagamento', () => {
  const csv = csvDoMes([item({ ajuste: '-5.50', total: '192.50', pagoEm: '2027-01-05' })])
  expect(csv.startsWith('\uFEFFNome;CPF;Vale;')).toBe(true)
  expect(csv.split('\r\n')[1]).toBe('"Ana Souza";"012.345.678-90";"Transporte";20;2;11,00;-5,50;192,50;05/01/2027')
})

test('o CSV não deixa um texto virar fórmula nem quebrar a coluna', () => {
  const [, primeira] = csvDoMes([item({ nome: '=HYPERLINK("x")', tipoNome: ' @soma; "vale"' })]).split('\r\n')
  expect(primeira).toContain(`"'=HYPERLINK(""x"")"`)
  expect(primeira).toContain(`"' @soma; ""vale"""`)
})
