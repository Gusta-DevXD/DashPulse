import type { BaseVale, DadosTipoVale, DadosVale, TipoVale, Vale } from './api/vales'
import { lerDinheiro } from './formato'

// Validações dos vales. Antecipam os erros comuns; a mensagem da API é mostrada na tela
type Erros<T> = Partial<Record<keyof T, string>>

export const BASES: Record<BaseVale, string> = { DIARIO: 'por dia', MENSAL: 'por mês' }

const TETO = 99999.99 // o mesmo da API
function lerValor(texto: string): { valor: number; erro?: string } {
  const valor = lerDinheiro(texto)
  if (valor === null) return { valor: 0, erro: 'Informe um valor maior que zero, como 11,00.' }
  return valor > TETO ? { valor, erro: 'O valor vai até 99.999,99.' } : { valor }
}
// "11.00" vira "11,00"
export const valorDigitado = (valor: string) => valor.replace('.', ',')

// ---- Tipo de vale ----
export type CamposTipoVale = { nome: string; base: BaseVale; valor: string; descontaFaltas: boolean; ativo: boolean }
export const TIPO_VAZIO: CamposTipoVale = { nome: '', base: 'DIARIO', valor: '', descontaFaltas: true, ativo: true }

export const camposDoTipo = (tipo: TipoVale): CamposTipoVale => ({
  nome: tipo.nome,
  base: tipo.base,
  valor: valorDigitado(tipo.valorPadrao),
  descontaFaltas: tipo.descontaFaltas,
  ativo: tipo.ativo,
})

export function validarTipoVale(c: CamposTipoVale): { erros: Erros<CamposTipoVale>; dados: DadosTipoVale } {
  const erros: Erros<CamposTipoVale> = {}
  const nome = c.nome.trim()
  const { valor, erro } = lerValor(c.valor)
  if (!nome) erros.nome = 'Informe o nome do vale.'
  else if (nome.length > 100) erros.nome = 'O nome deve ter no máximo 100 caracteres.'
  if (erro) erros.valor = erro
  return { erros, dados: { nome, base: c.base, valorPadrao: valor, descontaFaltas: c.descontaFaltas, ativo: c.ativo } }
}

// ---- Vale de um colaborador ----
export type CamposVale = { tipoId: string; valor: string; inicio: string; fim: string }
export const VALE_VAZIO: CamposVale = { tipoId: '', valor: '', inicio: '', fim: '' }

export const camposDoVale = (vale: Vale): CamposVale => ({
  tipoId: String(vale.tipoId),
  valor: valorDigitado(vale.valor),
  inicio: vale.inicio,
  fim: vale.fim ?? '',
})

export function validarVale(c: CamposVale): { erros: Erros<CamposVale>; dados: DadosVale & { tipoId: number } } {
  const erros: Erros<CamposVale> = {}
  const { valor, erro } = lerValor(c.valor)
  if (!c.tipoId) erros.tipoId = 'Escolha o tipo de vale.'
  if (erro) erros.valor = erro
  if (!c.inicio) erros.inicio = 'Informe a data de início.'
  // Datas em AAAA-MM-DD: comparar o texto é o mesmo que comparar as datas
  if (c.fim && c.inicio && c.fim < c.inicio) erros.fim = 'O fim não pode ser antes do início.'
  return { erros, dados: { tipoId: Number(c.tipoId), valor, inicio: c.inicio, fim: c.fim || null } }
}
