import { expect, test } from 'vitest'
import type { ItemCalendario } from '../src/api/calendario'
import { diaPorExtenso, diasDaSemana, itensPorDia, nomeDaSemana, nomeDoMes, ordenarTipos, rotuloDoDia, semanasDoMes, textoCurto } from '../src/calendarioMes'
import { juntarMeses } from '../src/painel'
import { periodoDoMes } from '../src/tempo'

const ferias = (colaboradorNome: string, inicio: string, fim: string): ItemCalendario => ({ tipo: 'FERIAS', inicio, fim, titulo: 'Férias', colaboradorNome })
const DEZEMBRO = periodoDoMes('2026-12')
const reuniao = (titulo: string, data: string, horaInicio: string): ItemCalendario => ({
  tipo: 'REUNIAO', inicio: data, fim: data, titulo, eventoId: 1, horaInicio, horaFim: '23:00', local: null,
})

test('dezembro de 2026 começa numa terça e ocupa 5 semanas', () => {
  const semanas = semanasDoMes('2026-12')
  expect(semanas).toHaveLength(5)
  expect(semanas[0]).toEqual([null, null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
  expect(semanas[4]).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null])
})

test('fevereiro de 2026 começa num domingo e cabe em 4 semanas certinhas', () => {
  const semanas = semanasDoMes('2026-02')
  expect(semanas).toHaveLength(4)
  expect(semanas.flat()).not.toContain(null)
  expect(semanas[3]![6]).toBe('2026-02-28')
})

test('a ausência que começa no mês anterior é cortada no mês', () => {
  const porDia = itensPorDia([ferias('Bruno', '2026-11-20', '2026-12-03')], DEZEMBRO)
  expect([...porDia.keys()]).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
})

test('a ausência que passa do mês também é cortada', () => {
  const porDia = itensPorDia([ferias('Ana', '2026-12-30', '2027-01-10')], DEZEMBRO)
  expect([...porDia.keys()]).toEqual(['2026-12-30', '2026-12-31'])
})

test('a semana vai de domingo a sábado, mesmo em dois meses', () => {
  expect(diasDaSemana('2026-12-27')).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
})

test('as férias que passam a virada aparecem uma vez por dia, só nos dias da semana', () => {
  const ana = ferias('Ana', '2026-12-30', '2027-01-10')
  const ano: ItemCalendario = { tipo: 'FERIADO', inicio: '2027-01-01', fim: '2027-01-01', titulo: 'Ano Novo' }
  // As férias vêm na resposta dos dois meses
  const porDia = itensPorDia(juntarMeses([[ana], [ana, ano]], '2026-12-27'), { de: '2026-12-27', ate: '2027-01-02' })
  expect([...porDia.keys()].sort()).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  expect(porDia.get('2027-01-01')).toEqual([ano, ana])
})

test('no mesmo dia: feriado, reuniões pela hora, depois as pessoas pelo nome', () => {
  const itens: ItemCalendario[] = [
    ferias('Bruno', '2026-12-20', '2026-12-26'),
    { tipo: 'EXAME', inicio: '2026-12-25', fim: '2026-12-25', titulo: 'Vencimento do exame', colaboradorNome: 'Ana' },
    reuniao('Fechamento', '2026-12-25', '14:00'),
    ferias('Ana', '2026-12-25', '2026-12-25'),
    { tipo: 'FERIADO', inicio: '2026-12-25', fim: '2026-12-25', titulo: 'Natal' },
    reuniao('Planejamento', '2026-12-25', '09:00'),
  ]
  expect(itensPorDia(itens, DEZEMBRO).get('2026-12-25')!.map(textoCurto)).toEqual([
    'Natal', '09:00 Planejamento', '14:00 Fechamento', 'Férias · Ana', 'Férias · Bruno', 'Exame · Ana',
  ])
})

test('o texto curto começa pelo tipo, para não depender só da cor', () => {
  expect(textoCurto({ tipo: 'AFASTAMENTO', inicio: '2026-12-01', fim: '2026-12-02', titulo: 'Afastamento', colaboradorNome: 'Ana' })).toBe('Afastamento · Ana')
})

test('os tipos da legenda saem sem repetir, na ordem do dia', () => {
  expect(ordenarTipos(['EXAME', 'FERIAS', 'FERIADO', 'FERIAS'])).toEqual(['FERIADO', 'FERIAS', 'EXAME'])
})

test('o rótulo do dia diz quantos itens há, e se é hoje', () => {
  expect(rotuloDoDia('2026-12-15', 3, '2026-12-22')).toBe('15 de dezembro: 3 itens')
  expect(rotuloDoDia('2026-12-01', 1, '2026-12-01')).toBe('Hoje, 1 de dezembro: 1 item')
  expect(rotuloDoDia('2026-12-02', 0, '2026-12-22')).toBe('2 de dezembro: nada marcado')
})

test('nome da semana: o ano só aparece quando ela é toda de outro ano', () => {
  expect(nomeDaSemana('2026-12-06', '2026-12-30')).toBe('6 a 12 de dezembro')
  expect(nomeDaSemana('2026-12-27', '2026-12-30')).toBe('27 de dezembro a 2 de janeiro')
  expect(nomeDaSemana('2026-12-27', '2027-01-01')).toBe('27 de dezembro a 2 de janeiro')
  expect(nomeDaSemana('2027-01-03', '2026-12-30')).toBe('3 a 9 de janeiro de 2027')
})

test('nomes do mês e do dia por extenso, sem depender do fuso', () => {
  expect(nomeDoMes('2026-12')).toBe('dezembro de 2026')
  expect(diaPorExtenso('2026-12-15')).toBe('terça-feira, 15 de dezembro')
  expect(diaPorExtenso('2027-01-01')).toBe('sexta-feira, 1 de janeiro')
})
