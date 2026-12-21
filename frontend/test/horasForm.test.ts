import { expect, test } from 'vitest'
import { camposDoHorario, HORARIO_VAZIO, validarAjuste, validarFeriado, validarHorario, validarMarcacao } from '../src/horasForm'

const HOJE = '2026-12-21'

test('marcação: normaliza a hora e barra data futura', () => {
  expect(validarMarcacao({ data: HOJE, hora: '8:05' }, HOJE)).toEqual({ erros: {}, dados: { data: HOJE, hora: '08:05' } })
  expect(Object.keys(validarMarcacao({ data: '2026-12-22', hora: '24:00' }, HOJE).erros)).toEqual(['data', 'hora'])
})

test('feriado: exige data e nome', () => {
  expect(Object.keys(validarFeriado({ data: '', nome: ' ' }).erros)).toEqual(['data', 'nome'])
  expect(validarFeriado({ data: '2026-12-25', nome: ' Natal ' }).dados.nome).toBe('Natal')
})

test('horário: converte HH:MM em minutos e trata vazio como folga', () => {
  const { erros, dados } = validarHorario({ ...HORARIO_VAZIO, nome: 'Horário 4', segunda: '08:30', sexta: '8', sabado: '2:00' })
  expect(erros).toEqual({})
  expect(dados).toMatchObject({ nome: 'Horário 4', domingo: 0, segunda: 510, sexta: 480, sabado: 120 })
})

test('horário: recusa jornada inválida e horário sem dia de trabalho', () => {
  expect(validarHorario({ ...HORARIO_VAZIO, nome: 'X', segunda: '8:99' }).erros.segunda).toMatch(/HH:MM/)
  expect(validarHorario({ ...HORARIO_VAZIO, nome: 'X' }).erros.segunda).toMatch(/ao menos um dia/)
  expect(validarHorario(HORARIO_VAZIO).erros.nome).toBeDefined()
})

test('horário: a edição devolve os minutos como HH:MM', () => {
  const c = camposDoHorario({ nome: 'H', domingo: 0, segunda: 510, terca: 510, quarta: 510, quinta: 510, sexta: 480, sabado: 120 })
  expect([c.domingo, c.segunda, c.sexta, c.sabado]).toEqual(['', '08:30', '08:00', '02:00'])
})

test('ajuste: o débito vira minutos negativos', () => {
  const base = { data: HOJE, sinal: 'debito', tempo: '1:30', tipo: 'AJUSTE', motivo: ' Pagamento ' } as const
  expect(validarAjuste(base, HOJE).dados).toEqual({ data: HOJE, minutos: -90, tipo: 'AJUSTE', motivo: 'Pagamento' })
  expect(validarAjuste({ ...base, sinal: 'credito' }, HOJE).dados.minutos).toBe(90)
  expect(Object.keys(validarAjuste({ ...base, tempo: '0', motivo: 'ab', data: '' }, HOJE).erros)).toEqual(['data', 'tempo', 'motivo'])
})
