import type { ItemCalendario, TipoItem } from './api/calendario'
import { mesDe, periodoDoMes, somarDias } from './tempo'

// Datas lidas e escritas em UTC: o dia não muda com o fuso de quem olha
const UTC = { timeZone: 'UTC' } as const
const emData = (iso: string) => new Date(`${iso}T00:00:00Z`)
const seguinte = (iso: string) => somarDias(iso, 1)
const DIA_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', ...UTC })
const EXTENSO = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', ...UTC })
const MES_ANO = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', ...UTC })

export const nomeDoMes = (mes: string) => MES_ANO.format(emData(`${mes}-01`)) // "dezembro de 2026"
export const diaPorExtenso = (iso: string) => EXTENSO.format(emData(iso)) // "terça-feira, 15 de dezembro"

// O que o leitor de tela lê no botão do dia: "15 de dezembro: 3 itens"
export function rotuloDoDia(iso: string, quantos: number, hoje: string): string {
  const itens = quantos === 0 ? 'nada marcado' : quantos === 1 ? '1 item' : `${quantos} itens`
  return `${iso === hoje ? 'Hoje, ' : ''}${DIA_MES.format(emData(iso))}: ${itens}`
}

// Semanas do mês, de domingo a sábado; null nas casas de fora do mês
export function semanasDoMes(mes: string): (string | null)[][] {
  const ultimo = Number(periodoDoMes(mes).ate.slice(8))
  const dias: (string | null)[] = [
    ...Array<null>(emData(`${mes}-01`).getUTCDay()).fill(null), // 0 = domingo
    ...Array.from({ length: ultimo }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`),
  ]
  while (dias.length % 7) dias.push(null)
  return Array.from({ length: dias.length / 7 }, (_, s) => dias.slice(s * 7, s * 7 + 7))
}

// Os 7 dias da semana que começa no domingo
export const diasDaSemana = (domingo: string) => Array.from({ length: 7 }, (_, i) => somarDias(domingo, i))

// "6 a 12 de dezembro", "27 de dezembro a 2 de janeiro". O ano só entra se a semana for toda de outro
export function nomeDaSemana(domingo: string, hoje: string): string {
  const sabado = somarDias(domingo, 6)
  const inicio = mesDe(domingo) === mesDe(sabado) ? String(Number(domingo.slice(8))) : DIA_MES.format(emData(domingo))
  const ano = hoje.slice(0, 4)
  const outroAno = !domingo.startsWith(ano) && !sabado.startsWith(ano)
  return `${inicio} a ${DIA_MES.format(emData(sabado))}${outroAno ? ` de ${sabado.slice(0, 4)}` : ''}`
}

// No mesmo dia: feriado, reuniões pela hora, depois as pessoas pelo nome
const ORDEM: TipoItem[] = ['FERIADO', 'REUNIAO', 'FERIAS', 'AFASTAMENTO', 'EXAME']
export const ordenarTipos = (tipos: Iterable<TipoItem>) => [...new Set(tipos)].sort((a, b) => ORDEM.indexOf(a) - ORDEM.indexOf(b))

// Os itens de cada dia. A ausência que começa antes ou termina depois do período (mês ou semana) é cortada nele
export function itensPorDia(itens: ItemCalendario[], { de, ate }: { de: string; ate: string }): Map<string, ItemCalendario[]> {
  const porDia = new Map<string, ItemCalendario[]>()
  for (const item of itens) {
    const fim = item.fim > ate ? ate : item.fim
    for (let dia = item.inicio < de ? de : item.inicio; dia <= fim; dia = seguinte(dia)) {
      porDia.set(dia, [...(porDia.get(dia) ?? []), item])
    }
  }
  for (const lista of porDia.values()) {
    lista.sort(
      (a, b) =>
        ORDEM.indexOf(a.tipo) - ORDEM.indexOf(b.tipo) ||
        (a.horaInicio ?? '').localeCompare(b.horaInicio ?? '') ||
        (a.colaboradorNome ?? a.titulo).localeCompare(b.colaboradorNome ?? b.titulo),
    )
  }
  return porDia
}

// Texto curto da grade. O tipo vem escrito no começo, para não depender só da cor
const CURTOS: Record<'FERIAS' | 'AFASTAMENTO' | 'EXAME', string> = { FERIAS: 'Férias', AFASTAMENTO: 'Afastamento', EXAME: 'Exame' }
export function textoCurto(item: ItemCalendario): string {
  if (item.tipo === 'REUNIAO') return `${item.horaInicio} ${item.titulo}`
  if (item.tipo === 'FERIADO') return item.titulo
  return `${CURTOS[item.tipo]} · ${item.colaboradorNome}`
}
