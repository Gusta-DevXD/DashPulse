import type { Cargo, DadosCargo } from './api/cargos'
import { lerDinheiro } from './formato'

// O que está digitado no formulário: tudo texto
export type CamposCargo = { nome: string; descricao: string; salario: string; carga: string }
export type ErrosCargo = Partial<Record<keyof CamposCargo, string>>

export const CARGO_VAZIO: CamposCargo = { nome: '', descricao: '', salario: '', carga: '' }

export const camposDe = (cargo: Cargo): CamposCargo => ({
  nome: cargo.nome,
  descricao: cargo.descricao ?? '',
  salario: cargo.salarioReferencia?.replace('.', ',') ?? '',
  carga: String(cargo.cargaHorariaSemanal),
})

// Mesmas regras do backend. "dados" só serve quando "erros" está vazio
export function validarCargo(campos: CamposCargo): { erros: ErrosCargo; dados: DadosCargo } {
  const erros: ErrosCargo = {}
  const nome = campos.nome.trim()
  const descricao = campos.descricao.trim()
  const salario = lerDinheiro(campos.salario)
  const carga = /^\d+$/.test(campos.carga.trim()) ? Number(campos.carga) : 0

  if (!nome) erros.nome = 'Informe o nome do cargo.'
  else if (nome.length > 100) erros.nome = 'O nome deve ter no máximo 100 caracteres.'
  if (descricao.length > 500) erros.descricao = 'A descrição deve ter no máximo 500 caracteres.'
  if (salario === null) erros.salario = 'Informe um valor maior que zero, como 3.500,00.'
  if (carga < 1 || carga > 44) erros.carga = 'Informe um número inteiro de 1 a 44.'

  return { erros, dados: { nome, descricao, salarioReferencia: salario ?? 0, cargaHorariaSemanal: carga } }
}
