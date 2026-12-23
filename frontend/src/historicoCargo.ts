import type { EntradaHistorico, Mudanca } from './api/cargos'
import { dinheiro } from './formato'

function textoDa({ campo, de, para }: Mudanca): string {
  switch (campo) {
    case 'nome':
      return `Nome: de ${de} para ${para}`
    case 'salarioReferencia':
      return `Salário: de ${dinheiro(String(de))} para ${dinheiro(String(para))}`
    case 'cargaHorariaSemanal':
      return `Carga: de ${de} h para ${para} h`
    // A descrição pode ter 500 caracteres: basta dizer que mudou
    case 'descricao':
      return 'Descrição alterada'
  }
}

// Uma linha por mudança
export function textosDe({ acao, mudancas }: EntradaHistorico): string[] {
  if (acao === 'CRIAR') return ['Cargo criado']
  return mudancas ? mudancas.map(textoDa) : ['Alterado (sem detalhes)']
}
