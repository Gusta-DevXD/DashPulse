import { expect, test } from 'vitest'
import type { ItemCalendario, TipoItem } from '../src/api/calendario'
import type { Pendencia } from '../src/api/pendencias'
import { avisoDoBanco, cartoesDe, foraEm, juntarMeses, mesesDe, proximosDias, resumoPendencias } from '../src/painel'

const item = (tipo: TipoItem, inicio: string, fim = inicio, titulo = tipo as string): ItemCalendario => ({ tipo, inicio, fim, titulo })
const pendencia = (dias: number): Pendencia => ({
  colaboradorId: 1, colaboradorNome: 'Ana', tipo: 'FERIAS', descricao: 'Começar férias',
  vencimento: '2026-12-23', situacao: dias < 0 ? 'VENCIDO' : 'PROXIMO', dias,
})

test('cada perfil tem os seus cartões', () => {
  const nomes = (perfil: Parameters<typeof cartoesDe>[0]) => cartoesDe(perfil).map((c) => c.nome)
  const equipe = ['Vencidas', 'Vencem em 30 dias', 'Fora hoje', 'Colaboradores ativos']
  for (const perfil of ['ADMIN', 'RH', 'FINANCEIRO'] as const) expect(nomes(perfil)).toEqual(equipe)
  expect(nomes('GESTOR')).toEqual(['Vencidas', 'Vencem em 30 dias', 'Fora hoje', 'Reuniões em 7 dias'])
  expect(nomes('FUNCIONARIO')).toEqual(['Meu banco de horas', 'De férias hoje', 'Reuniões em 7 dias'])
})

test('o cartão só leva a uma tela que o perfil abre', () => {
  const telas = (perfil: Parameters<typeof cartoesDe>[0]) => cartoesDe(perfil).map((c) => c.para)
  expect(telas('RH')).toEqual(['/pendencias?dias=30', '/pendencias?dias=30', '/ausencias', '/colaboradores'])
  expect(telas('FINANCEIRO')[2]).toBeUndefined() // não abre férias
  expect(telas('FUNCIONARIO')).toEqual(['/meu-ponto', undefined, undefined])
})

test('separa as vencidas das que vencem, com hoje entre as que vencem', () => {
  const resumo = resumoPendencias([-3, -1, 0, 5, 10, 20].map(pendencia))
  expect([resumo.vencidas, resumo.aVencer]).toEqual([2, 4])
  expect(resumo.primeiras.map((p) => p.dias)).toEqual([-3, -1, 0, 5, 10])
})

test('no fim do mês busca também o seguinte, inclusive na virada do ano', () => {
  expect(mesesDe('2026-12-25')).toEqual(['2026-12'])
  expect(mesesDe('2026-12-26')).toEqual(['2026-12', '2027-01'])
})

test('a ausência que atravessa o mês não aparece duas vezes', () => {
  const ferias = item('FERIAS', '2026-12-30', '2027-01-10')
  const ano = item('FERIADO', '2027-01-01')
  expect(juntarMeses([[ferias], [ferias, ano]], '2026-12-28')).toEqual([ferias, ano])
})

test('fora hoje conta o primeiro e o último dia, e só férias e afastamentos', () => {
  const itens = [
    item('FERIAS', '2026-12-10', '2026-12-23'),
    item('AFASTAMENTO', '2026-12-23', '2026-12-30'),
    item('FERIAS', '2026-12-24', '2027-01-05'),
    item('FERIADO', '2026-12-23'),
  ]
  expect(foraEm(itens, '2026-12-23')).toEqual(itens.slice(0, 2))
})

test('próximos 7 dias: o que começa de hoje a hoje + 6, sem exames', () => {
  const dentro = [item('REUNIAO', '2026-12-28'), item('FERIADO', '2027-01-01'), item('FERIAS', '2027-01-03', '2027-01-20')]
  const fora = [item('FERIAS', '2026-12-20', '2026-12-31'), item('EXAME', '2026-12-29'), item('REUNIAO', '2027-01-04')]
  expect(proximosDias([...dentro, ...fora], '2026-12-28')).toEqual(dentro)
})

test('banco de horas sem saldo: explica o motivo; outra falha segue como falha', () => {
  expect(avisoDoBanco(404)).toContain('não está ligado')
  expect(avisoDoBanco(409)).toContain('não iniciado')
  expect(avisoDoBanco(500)).toBeUndefined()
})
