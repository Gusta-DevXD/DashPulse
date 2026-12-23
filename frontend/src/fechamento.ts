import type { ItemDoMes, ItemHistorico, ItemParaFechar, MesDeVales } from './api/vales'
import { data, dinheiro, lerDinheiro } from './formato'
import { BASES } from './valeForm'

// Conta, validação e CSV do fechamento dos vales. A API refaz a conta ao fechar

// O que foi digitado numa linha da prévia
export type Digitado = { dias: string; ajuste: string; motivo: string }
export const NADA: Digitado = { dias: '', ajuste: '', motivo: '' }

// Dinheiro em centavos inteiros, como na API, para não errar na soma
export const centavos = (valor: string) => Math.round(Number(valor) * 100)
export const emReais = (total: number) => dinheiro((total / 100).toFixed(2))

// "-5,50", "10" ou vazio (sem ajuste). Devolve em centavos; null: não dá para entender
export function lerAjuste(texto: string): number | null {
  const limpo = texto.trim()
  const numero = limpo.replace(/^[+\-−]/, '').trim()
  if (!limpo || /^0+(,0{1,2})?$/.test(numero)) return 0
  const valor = lerDinheiro(numero)
  if (valor === null || valor > 99999.99) return null
  return Math.round(valor * 100) * (/^[-−]/.test(limpo) ? -1 : 1)
}

// Uma linha da prévia com o que foi digitado. "total" null: faltam os dias
export function linhaDaPrevia(item: ItemDoMes, digitado: Digitado, diasDoMes: number) {
  const erros: Partial<Record<keyof Digitado, string>> = {}

  // Sem horário cadastrado, os dias são digitados
  const digitaDias = item.base === 'DIARIO' && item.dias === null
  let dias = item.dias
  if (digitaDias) {
    const texto = digitado.dias.trim()
    if (!texto) erros.dias = 'Informe os dias.'
    else if (!/^\d+$/.test(texto) || Number(texto) > diasDoMes) erros.dias = `Informe um número de 0 a ${diasDoMes}.`
    else dias = Number(texto)
  }

  const ajuste = lerAjuste(digitado.ajuste)
  const motivo = digitado.motivo.trim()
  if (ajuste === null) erros.ajuste = 'Informe um valor como 10,00 ou -5,50.'
  else if (ajuste !== 0 && !motivo) erros.motivo = 'Informe o motivo do ajuste.'

  // Mais faltas do que dias não gera dívida para o mês seguinte
  const quantidade = item.base === 'MENSAL' ? 1 : dias === null ? null : Math.max(0, dias - item.faltas)
  const total = quantidade === null ? null : Math.max(0, quantidade * centavos(item.valor) + (ajuste ?? 0))
  return { digitaDias, dias, ajuste: ajuste ?? 0, motivo, total, erros }
}

// Só o necessário: o pedido tem limite de tamanho, e sem ajuste a API já entende zero
export function itemParaFechar(item: ItemDoMes, linha: ReturnType<typeof linhaDaPrevia>): ItemParaFechar {
  return {
    valeId: item.valeId,
    total: linha.total! / 100,
    ...(linha.digitaDias && { dias: linha.dias! }),
    ...(linha.ajuste !== 0 && { ajuste: linha.ajuste / 100, ajusteMotivo: linha.motivo }),
  }
}

// A conta de um item: "R$ 11,00 por dia, 20 dias, 1 falta". Vale para a prévia, o mês fechado e o histórico
export function contaDoItem(item: ItemDoMes | ItemHistorico): string {
  const partes = [`${dinheiro(item.valor)} ${BASES[item.base]}`]
  if (item.dias !== null) partes.push(`${item.dias} ${item.dias === 1 ? 'dia' : 'dias'}`)
  if (item.faltas > 0) partes.push(`${item.faltas} ${item.faltas === 1 ? 'falta' : 'faltas'}`)
  if (item.ajusteMotivo !== null) partes.push(`ajuste de ${dinheiro(item.ajuste)}: ${item.ajusteMotivo}`)
  return partes.join(', ')
}

export const periodoDasFaltas = ({ faltasDe, faltasAte }: MesDeVales) =>
  faltasDe > faltasAte ? 'Nenhum dia novo de faltas para descontar.' : `Faltas descontadas de ${data(faltasDe)} a ${data(faltasAte)}.`

// Um texto começando com estes sinais viraria fórmula no Excel: o apóstrofo o mantém como texto
const texto = (valor: string) => {
  const seguro = /^\s*[=+\-@＝＋－＠]|^[\t\r]/.test(valor) ? `'${valor}` : valor
  return `"${seguro.replaceAll('"', '""')}"`
}
const numero = (valor: string) => valor.replace('.', ',')
// Com pontos e traço o Excel não vira número, o que apagaria o zero da frente
const cpf = (valor: string) => valor.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')

// O mês fechado em planilha. O BOM faz o Excel ler os acentos; ";" é o separador em português
export function csvDoMes(itens: ItemDoMes[]): string {
  const cabecalho = ['Nome', 'CPF', 'Vale', 'Dias', 'Faltas', 'Valor', 'Ajuste', 'Total', 'Pago em']
  const linhas = itens.map((i) => [
    texto(i.nome), texto(cpf(i.cpf)), texto(i.tipoNome), i.dias ?? '', i.faltas,
    numero(i.valor), numero(i.ajuste), numero(i.total ?? ''), i.pagoEm ? data(i.pagoEm) : '',
  ])
  return `\uFEFF${[cabecalho, ...linhas].map((colunas) => colunas.join(';')).join('\r\n')}\r\n`
}
