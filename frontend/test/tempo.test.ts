import { expect, test } from 'vitest'
import { diaDaSemana, domingoDe, ehData, ehMes, hhmm, lerHhmm, periodoDoMes, saldoHhmm, somarMes } from '../src/tempo'

test('só aceita data que existe, de 2000 a 2099', () => {
  expect(ehData('2026-12-30')).toBe(true)
  expect(ehData('2028-02-29')).toBe(true)
  for (const texto of ['', '2026-12', '2026-02-29', '2026-02-31', '2026-13-01', '1999-12-31', '2100-01-01', '30/12/2026', '2026-12-30x']) {
    expect(ehData(texto), texto).toBe(false)
  }
})

test('o domingo da semana, também na virada do mês e do ano', () => {
  expect(domingoDe('2026-12-27')).toBe('2026-12-27') // já é domingo
  expect(domingoDe('2026-12-30')).toBe('2026-12-27')
  expect(domingoDe('2027-01-02')).toBe('2026-12-27') // sábado
  expect(domingoDe('2027-01-03')).toBe('2027-01-03')
})

test('formata minutos como HH:MM e o saldo com sinal', () => {
  expect(hhmm(510)).toBe('08:30')
  expect(hhmm(10054)).toBe('167:34')
  expect(saldoHhmm(-26)).toBe('−00:26')
  expect(saldoHhmm(90)).toBe('+01:30')
  expect(saldoHhmm(0)).toBe('00:00')
})

test('lê HH:MM, H:MM e horas cheias; recusa o resto', () => {
  expect(lerHhmm('08:30')).toBe(510)
  expect(lerHhmm('8:30')).toBe(510)
  expect(lerHhmm(' 8 ')).toBe(480)
  expect(lerHhmm('24:00')).toBe(1440)
  for (const ruim of ['', 'abc', '8:75', '25:00', '24:01', '-1:00', '8:3']) expect(lerHhmm(ruim), ruim).toBeNull()
})

test('lê só números, como o teclado do celular digita', () => {
  expect(lerHhmm('0830')).toBe(510)
  expect(lerHhmm('830')).toBe(510)
  expect(lerHhmm('2400')).toBe(1440)
  for (const ruim of ['2401', '0875', '12345', '8:300']) expect(lerHhmm(ruim), ruim).toBeNull()
})

test('soma meses virando o ano e reconhece um mês completo', () => {
  expect(somarMes('2026-12', 1)).toBe('2027-01')
  expect(somarMes('2026-01', -1)).toBe('2025-12')
  expect(somarMes('2026-05', 0)).toBe('2026-05')
  expect(ehMes('2026-12')).toBe(true)
  for (const ruim of ['2026-13', '2026-00', '2026-1', '', '2026']) expect(ehMes(ruim), ruim).toBe(false)
})

test('o período do mês vai do dia 1 ao último, inclusive em ano bissexto', () => {
  expect(periodoDoMes('2026-11')).toEqual({ de: '2026-11-01', ate: '2026-11-30' })
  expect(periodoDoMes('2028-02')).toEqual({ de: '2028-02-01', ate: '2028-02-29' })
  expect(periodoDoMes('2026-12').ate).toBe('2026-12-31')
})

test('o dia da semana não muda com o fuso', () => {
  expect(diaDaSemana('2026-11-03')).toBe('ter')
  expect(diaDaSemana('2026-11-01')).toBe('dom')
})
