import { describe, expect, test } from 'vitest'
import type { DiaEspelho, Espelho, EspelhoDaEquipe, HorasDoColaborador } from '../src/api/horas'
import { observacaoDoDia } from '../src/espelho'
import { gerarArquivo, nomesDasAbas, planilhaDaEquipe, planilhaDoColaborador, type Aba } from '../src/planilhaHoras'

const AGORA = new Date(2026, 11, 30, 13, 5) // 30/12/2026 às 13:05, no fuso de quem usa

const dia = (data: string, troca: Partial<DiaEspelho> = {}): DiaEspelho => ({
  data, marcacoes: [], carga: 480, trabalhado: 0, extras: 0, faltas: 0, saldo: 0, incompleto: false, ...troca,
})
const DIAS = [
  dia('2026-11-02', { carga: 0, semCarga: 'FERIADO' }),
  dia('2026-11-03', { marcacoes: ['08:00', '12:00', '13:00', '16:34'], trabalhado: 454, faltas: 26, saldo: -26 }),
  dia('2026-11-04', { marcacoes: ['08:00', '12:00', '13:00'], trabalhado: 240, faltas: 240, saldo: -240, incompleto: true }),
  dia('2026-11-05', { marcacoes: ['08:00', '12:00', '13:00', '17:34'], trabalhado: 514, extras: 34, saldo: 34 }),
]
const TOTAIS = { carga: 1440, trabalhado: 1208, extras: 34, faltas: 266, saldo: -232 }
const HORARIO = { id: 1, nome: 'Horário 4' }
const ESPELHO: Espelho = { colaborador: { id: 3, nome: 'Ana Souza' }, horario: HORARIO, de: '2026-11-01', ate: '2026-11-30', dias: DIAS, totais: TOTAIS }

const pessoa = (id: number, nome: string, troca: Partial<HorasDoColaborador> = {}, ativo = true): HorasDoColaborador => ({
  colaborador: { id, nome, ativo }, horario: HORARIO, dias: DIAS, totais: TOTAIS, ...troca,
})
const equipe = (colaboradores: HorasDoColaborador[], mes = '2026-11'): EspelhoDaEquipe => ({ mes, de: `${mes}-01`, ate: `${mes}-30`, colaboradores })

// O valor de cada célula, sem o estilo: é o que se lê na planilha
type Celula = Aba['data'][number][number]
const valor = (c: Celula) => (c && typeof c === 'object' && !(c instanceof Date) ? c.value : c) ?? null
const linhas = (aba: Aba) => aba.data.map((linha) => linha.map(valor))
const minutos = (v: unknown) => Math.round((v as number) * 1440)

describe('planilha de um colaborador', () => {
  const { nome, abas } = planilhaDoColaborador(ESPELHO, AGORA)
  const [titulo, geracao, cabecalho, ...resto] = linhas(abas[0]!)

  test('uma aba com o nome da pessoa, o título, a data de geração e o cabeçalho fixo', () => {
    expect(nome).toBe('horas-2026-11-ana-souza.xlsx')
    expect(abas.map((a) => a.sheet)).toEqual(['Ana Souza'])
    expect(titulo).toEqual(['Horas de 11/2026: Ana Souza (Horário 4)'])
    expect(geracao![0]).toMatch(/^Gerada em 30\/12\/2026,? 13:05\. Conferência: não substitui o espelho oficial do relógio\.$/)
    expect(cabecalho).toEqual(['Data', 'Dia', 'Marcações', 'Carga', 'Trabalhado', 'Extras', 'Faltas', 'Saldo', 'Observação'])
    expect(abas[0]!.stickyRowsCount).toBe(3)
  })

  test('uma linha por dia, com data de verdade e horas em número', () => {
    const [feriado, falta, incompleto, extra] = resto
    expect(feriado).toEqual([new Date('2026-11-02T00:00:00Z'), 'seg', '', 0, 0, 0, 0, '00:00', 'Feriado'])
    expect(falta!.slice(1, 3)).toEqual(['ter', '08:00 12:00 13:00 16:34'])
    expect(falta!.slice(3, 7).map(minutos)).toEqual([480, 454, 0, 26])
    expect(incompleto![8]).toBe('Marcação incompleta')
    expect(minutos(extra![5])).toBe(34)
  })

  test('as horas usam o formato que passa de 24 h e as datas, o brasileiro', () => {
    const formatos = abas[0]!.data[4]!.map((c) => (c && typeof c === 'object' && 'format' in c ? c.format : undefined))
    expect(formatos).toEqual(['dd/mm/yyyy', undefined, undefined, '[hh]:mm', '[hh]:mm', '[hh]:mm', '[hh]:mm', undefined, undefined])
  })

  test('o saldo é texto com sinal, porque o Excel não mostra hora negativa', () => {
    expect(resto.slice(0, 4).map((l) => l[7])).toEqual(['00:00', '-00:26', '-04:00', '+00:34'])
  })

  test('a última linha traz os totais da API', () => {
    const total = resto.at(-1)!
    expect([total[0], total[1], total[2], total[7]]).toEqual(['Total', null, null, '-03:52'])
    expect(total.slice(3, 7).map(minutos)).toEqual([1440, 1208, 34, 266])
    expect(resto).toHaveLength(DIAS.length + 1)
  })
})

describe('planilha de todos', () => {
  test('Resumo primeiro, depois uma aba por pessoa', () => {
    const { nome, abas } = planilhaDaEquipe(equipe([pessoa(1, 'Ana Souza'), pessoa(2, 'Bia Lima')]), AGORA)
    expect(nome).toBe('horas-2026-11.xlsx')
    expect(abas.map((a) => a.sheet)).toEqual(['Resumo', 'Ana Souza', 'Bia Lima'])

    const [titulo, , cabecalho, ana, ...outras] = linhas(abas[0]!)
    expect(titulo).toEqual(['Horas de 11/2026'])
    expect(cabecalho).toEqual(['Colaborador', 'Horário', 'Carga', 'Trabalhado', 'Extras', 'Faltas', 'Saldo', 'Dias incompletos', 'Observação'])
    expect([ana![0], ana![1], ana![6], ana![7], ana![8]]).toEqual(['Ana Souza', 'Horário 4', '-03:52', 1, ''])
    expect(ana!.slice(2, 6).map(minutos)).toEqual([1440, 1208, 34, 266])
    expect(outras).toHaveLength(1)
  })

  test('sem horário aparece só no Resumo, com as horas vazias', () => {
    const { abas } = planilhaDaEquipe(equipe([pessoa(1, 'Ana Souza', { horario: null, dias: [], totais: null })]), AGORA)
    expect(abas.map((a) => a.sheet)).toEqual(['Resumo'])
    expect(linhas(abas[0]!)[3]).toEqual(['Ana Souza', null, null, null, null, null, null, null, 'Sem horário cadastrado'])
  })

  test('inativo leva o aviso no Resumo e na própria aba', () => {
    const { abas } = planilhaDaEquipe(equipe([pessoa(1, 'Ana Souza', {}, false)]), AGORA)
    expect(linhas(abas[0]!)[3]![8]).toBe('Inativo: confira as faltas após a saída')
    expect(linhas(abas[1]!)[0]).toEqual(['Horas de 11/2026: Ana Souza (Horário 4). Inativo: confira as faltas após a saída'])
  })

  test('inativo sem horário leva os dois avisos', () => {
    const { abas } = planilhaDaEquipe(equipe([pessoa(1, 'Ana Souza', { horario: null, dias: [], totais: null }, false)]), AGORA)
    expect(linhas(abas[0]!)[3]![8]).toBe('Sem horário cadastrado. Inativo: confira as faltas após a saída')
  })
})

test('o mês atual sai como parcial, no título e no nome do arquivo', () => {
  const todos = planilhaDaEquipe(equipe([pessoa(1, 'Ana Souza')], '2026-12'), AGORA)
  expect(todos.nome).toBe('horas-2026-12-parcial.xlsx')
  expect(linhas(todos.abas[0]!)[0]).toEqual(['Horas de 12/2026. Parcial até 30/12/2026'])
  const uma = planilhaDoColaborador({ ...ESPELHO, de: '2026-12-01', ate: '2026-12-31' }, AGORA)
  expect(uma.nome).toBe('horas-2026-12-ana-souza-parcial.xlsx')
  expect(linhas(uma.abas[0]!)[0]).toEqual(['Horas de 12/2026: Ana Souza (Horário 4). Parcial até 30/12/2026'])
})

test('o nome do arquivo fica sem acento e sem símbolo', () => {
  const nome = planilhaDoColaborador({ ...ESPELHO, colaborador: { id: 1, nome: "José D'Ávila / Conceição" } }, AGORA).nome
  expect(nome).toBe('horas-2026-11-jose-d-avila-conceicao.xlsx')
})

describe('nome das abas', () => {
  test('tira o que o Excel recusa e nunca fica vazio', () => {
    expect(nomesDasAbas(["Ana [RH] / Sul: 1*?\\", "'Bia'", '???'])).toEqual(['Ana RH Sul 1', 'Bia', 'Colaborador'])
  })

  test('limita a 31 caracteres e numera os repetidos, sem diferenciar maiúsculas', () => {
    const longo = 'Maria Aparecida dos Santos Oliveira Lima'
    const nomes = nomesDasAbas([longo, longo, 'Ana', 'ANA', 'resumo'], ['Resumo'])
    expect(nomes).toEqual(['Maria Aparecida dos Santos Oliv', 'Maria Aparecida dos Santos (2)', 'Ana', 'ANA (2)', 'resumo (2)'])
    expect(Math.max(...nomes.map((n) => n.length))).toBeLessThanOrEqual(31)
  })
})

test('a observação do dia é a mesma da tela', () => {
  expect(observacaoDoDia(DIAS[0]!)).toBe('Feriado')
  expect(observacaoDoDia(dia('2026-11-06', { semCarga: 'AUSENCIA', incompleto: true }))).toBe('Férias ou afastamento. Marcação incompleta')
  expect(observacaoDoDia(dia('2026-11-06', { semCarga: 'FUTURO' }))).toBe('')
  expect(observacaoDoDia(DIAS[1]!)).toBe('')
})

test('gera um .xlsx de verdade, que é um zip', async () => {
  const arquivo = await gerarArquivo(planilhaDaEquipe(equipe([pessoa(1, 'Ana Souza')]), AGORA))
  expect(arquivo.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  expect(new TextDecoder().decode((await arquivo.arrayBuffer()).slice(0, 2))).toBe('PK')
})
