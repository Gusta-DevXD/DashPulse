import type { Cell, Row } from 'write-excel-file/universal-single-thread'
import type { DiaEspelho, Espelho, EspelhoDaEquipe, Totais } from './api/horas'
import { observacaoDoDia } from './espelho'
import { data, dataHora, hojeLocal } from './formato'
import { salvarArquivo } from './salvarArquivo'
import { diaDaSemana, mesDe, saldoHhmm } from './tempo'

export type Aba = { sheet: string; data: Row[]; columns: { width: number }[]; stickyRowsCount: number }
export type Planilha = { nome: string; abas: Aba[] }

const SEM_HORARIO = 'Sem horário cadastrado'
const INATIVO = 'Inativo: confira as faltas após a saída'

// ---- Células ----
const NEGRITO = { fontWeight: 'bold' } as const
const negrito = (value: string): Cell => ({ value, ...NEGRITO })
const cabecalho = (nomes: string[]): Row => nomes.map((value) => ({ value, ...NEGRITO, backgroundColor: '#E5E7EB' }))
// Para o Excel, 1 é um dia inteiro. O [hh] deixa o total passar de 24 horas
const hora = (minutos: number, estilo = {}): Cell => ({ value: minutos / 1440, format: '[hh]:mm', ...estilo })
// O Excel mostra #### numa hora negativa: o saldo vai como texto, com o "-" do teclado
const saldo = (minutos: number, estilo = {}): Cell => ({ value: saldoHhmm(minutos).replace('−', '-'), align: 'right', ...estilo })
// Em UTC, como a biblioteca converte: o fuso não muda o dia
const dataDoDia = (iso: string): Cell => ({ value: new Date(`${iso}T00:00:00Z`), format: 'dd/mm/yyyy' })
const horas = (t: Totais, estilo = {}): Cell[] => [
  ...[t.carga, t.trabalhado, t.extras, t.faltas].map((minutos) => hora(minutos, estilo)),
  saldo(t.saldo, estilo),
]

// ---- Textos ----
const juntar = (...partes: (string | false)[]) => partes.filter(Boolean).join('. ')
const parcial = (mes: string, agora: Date) => mes === mesDe(hojeLocal(agora))
const ateHoje = (mes: string, agora: Date) => parcial(mes, agora) && `Parcial até ${data(hojeLocal(agora))}`
const geradaEm = (agora: Date) => `Gerada em ${dataHora(agora.toISOString())}. Conferência: não substitui o espelho oficial do relógio.`

// "José D'Ávila" vira "jose-d-avila"
const semAcento = (texto: string) =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const nomeDoArquivo = (mes: string, agora: Date, pessoa = '') =>
  `${['horas', mes, semAcento(pessoa), parcial(mes, agora) && 'parcial'].filter(Boolean).join('-')}.xlsx`

// O Excel recusa []/\:*? no nome da aba, apóstrofo nas pontas, mais de 31 caracteres e nome repetido
// (sem diferenciar maiúsculas). "usados" são as abas que já existem no arquivo
export function nomesDasAbas(nomes: string[], usados: string[] = []): string[] {
  const existentes = new Set(usados.map((n) => n.toLowerCase()))
  return nomes.map((nome) => {
    const limpo = nome.replace(/[[\]/\\:*?]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^'+|'+$/g, '').trim() || 'Colaborador'
    let aba = limpo.slice(0, 31).trim()
    for (let n = 2; existentes.has(aba.toLowerCase()); n++) aba = `${limpo.slice(0, 31 - ` (${n})`.length).trim()} (${n})`
    existentes.add(aba.toLowerCase())
    return aba
  })
}

// ---- Abas ----
const LARGURAS_DIAS = [12, 6, 30, 10, 12, 10, 10, 10, 42].map((width) => ({ width }))
const LARGURAS_RESUMO = [34, 22, 10, 12, 10, 10, 10, 17, 60].map((width) => ({ width }))

// Os dias de uma pessoa. As três primeiras linhas ficam fixas ao rolar
const abaDosDias = (sheet: string, titulo: string, dias: DiaEspelho[], totais: Totais, agora: Date): Aba => ({
  sheet,
  columns: LARGURAS_DIAS,
  stickyRowsCount: 3,
  data: [
    [negrito(titulo)],
    [geradaEm(agora)],
    cabecalho(['Data', 'Dia', 'Marcações', 'Carga', 'Trabalhado', 'Extras', 'Faltas', 'Saldo', 'Observação']),
    ...dias.map((d): Row => [dataDoDia(d.data), diaDaSemana(d.data), d.marcacoes.join(' '), ...horas(d), observacaoDoDia(d)]),
    [negrito('Total'), null, null, ...horas(totais, NEGRITO)],
  ],
})

// Um colaborador, com os dados que já estão na tela
export function planilhaDoColaborador(e: Espelho, agora = new Date()): Planilha {
  const mes = mesDe(e.de)
  const titulo = juntar(`Horas de ${data(mes)}: ${e.colaborador.nome} (${e.horario.nome})`, ateHoje(mes, agora))
  const [aba] = nomesDasAbas([e.colaborador.nome])
  return { nome: nomeDoArquivo(mes, agora, e.colaborador.nome), abas: [abaDosDias(aba!, titulo, e.dias, e.totais, agora)] }
}

// Todos: o Resumo e uma aba para cada pessoa com horário. Sem horário não há cálculo, só a linha no Resumo
export function planilhaDaEquipe({ mes, colaboradores }: EspelhoDaEquipe, agora = new Date()): Planilha {
  const titulo = `Horas de ${data(mes)}` // "2026-11" vira "11/2026"
  const resumo: Aba = {
    sheet: 'Resumo',
    columns: LARGURAS_RESUMO,
    stickyRowsCount: 3,
    data: [
      [negrito(juntar(titulo, ateHoje(mes, agora)))],
      [geradaEm(agora)],
      cabecalho(['Colaborador', 'Horário', 'Carga', 'Trabalhado', 'Extras', 'Faltas', 'Saldo', 'Dias incompletos', 'Observação']),
      ...colaboradores.map(({ colaborador, horario, dias, totais }): Row => {
        const aviso = juntar(!totais && SEM_HORARIO, !colaborador.ativo && INATIVO)
        if (!horario || !totais) return [colaborador.nome, null, null, null, null, null, null, null, aviso]
        return [colaborador.nome, horario.nome, ...horas(totais), dias.filter((d) => d.incompleto).length, aviso]
      }),
    ],
  }

  const comHoras = colaboradores.flatMap((c) => (c.horario && c.totais ? [{ ...c, horario: c.horario, totais: c.totais }] : []))
  const nomes = nomesDasAbas(comHoras.map((c) => c.colaborador.nome), [resumo.sheet])
  const abas = comHoras.map(({ colaborador, horario, dias, totais }, i) => {
    const inteiro = juntar(`${titulo}: ${colaborador.nome} (${horario.nome})`, ateHoje(mes, agora), !colaborador.ativo && INATIVO)
    return abaDosDias(nomes[i]!, inteiro, dias, totais, agora)
  })
  return { nome: nomeDoArquivo(mes, agora), abas: [resumo, ...abas] }
}

// ---- Arquivo ----
// A biblioteca só é baixada aqui, no clique. Esta entrada não usa Web Worker, que a CSP não aceita
export async function gerarArquivo({ abas }: Planilha): Promise<Blob> {
  const { default: escrever } = await import('write-excel-file/universal-single-thread')
  return escrever(abas).toBlob()
}

export const baixarPlanilha = async (planilha: Planilha) => salvarArquivo(await gerarArquivo(planilha), planilha.nome)
