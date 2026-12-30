import { expect, test } from 'vitest'
import { textoDa } from '../src/alteracoes'
import type { Alteracao } from '../src/api/alteracoes'

// A linha inteira, como a pessoa lê
function linha(entidade: string, acao: string, nome: string | null, resto: Partial<Alteracao> = {}) {
  const { antes, nome: escrito, depois } = textoDa({
    quando: '2026-12-29T17:10:00.000Z', autor: 'rh@empresa.com', entidade, acao, nome, tipo: null, colaboradorId: null, quantidade: 1, ...resto,
  })
  return antes + escrito + depois
}

test.each([
  ['Colaborador', 'CRIAR', 'João Lima', 'Cadastro de João Lima criado'],
  ['Colaborador', 'EDITAR', 'João Lima', 'Cadastro de João Lima alterado'],
  ['Colaborador', 'DESATIVAR', 'João Lima', 'Cadastro de João Lima desativado'],
  ['Colaborador', 'ATIVAR', 'João Lima', 'Cadastro de João Lima reativado'],
  ['Falta', 'EXCLUIR', 'Ana Reis', 'Falta de Ana Reis excluída'],
  ['Exame', 'CRIAR', 'Ana Reis', 'Exame de Ana Reis lançado'],
  ['Anexo', 'CRIAR', 'Ana Reis', 'Anexo de Ana Reis enviado'],
  ['AjusteHoras', 'CRIAR', 'João Lima', 'Ajuste de horas de João Lima lançado'],
  ['ValeColaborador', 'EDITAR', 'João Lima', 'Vale de João Lima alterado'],
  ['Cargo', 'EDITAR', 'Analista', 'Cargo Analista alterado'],
  ['Feriado', 'CRIAR', 'Natal', 'Feriado Natal criado'],
  ['Horario', 'EXCLUIR', 'Comercial', 'Horário Comercial excluído'],
  ['TipoVale', 'CRIAR', 'Transporte', 'Tipo de vale Transporte criado'],
  ['Evento', 'CRIAR', 'Metas', 'Reunião "Metas" marcada'],
  ['Usuario', 'ATIVAR', 'ana@empresa.com', 'Usuário ana@empresa.com ativado'],
  ['FechamentoVale', 'CRIAR', '2026-12', 'Vales de 12/2026 fechados'],
  ['FechamentoVale', 'EXCLUIR', '2026-12', 'Vales de 12/2026 reabertos'],
  ['FechamentoVale', 'EDITAR', '2026-12', 'Pagamento dos vales de 12/2026 alterado'],
])('%s %s', (entidade, acao, nome, esperado) => {
  expect(linha(entidade, acao, nome)).toBe(esperado)
})

test('férias, afastamento e atestado são escritos pelo tipo', () => {
  expect(linha('Ausencia', 'CRIAR', 'Maria Souza', { tipo: 'FERIAS' })).toBe('Férias de Maria Souza lançadas')
  expect(linha('Ausencia', 'EXCLUIR', 'Maria Souza', { tipo: 'AFASTAMENTO' })).toBe('Afastamento de Maria Souza excluído')
  expect(linha('Solicitacao', 'APROVAR', 'Maria Souza', { tipo: 'FERIAS' })).toBe('Férias de Maria Souza aprovadas')
  expect(linha('Solicitacao', 'RECUSAR', 'Ana Reis', { tipo: 'ATESTADO' })).toBe('Atestado de Ana Reis recusado')
})

test('a importação diz quantas pessoas', () => {
  expect(linha('Colaborador', 'CRIAR', null, { quantidade: 40 })).toBe('40 colaboradores importados')
})

test('sem o nome, a frase continua inteira', () => {
  expect(linha('Falta', 'EXCLUIR', null)).toBe('Falta excluída')
  expect(linha('Evento', 'EXCLUIR', null)).toBe('Reunião excluída')
})

test('assunto que a tela ainda não conhece não quebra o Início', () => {
  expect(linha('Novidade', 'CRIAR', 'X')).toBe('Registro alterado')
  expect(linha('Cargo', 'ARQUIVAR', 'X')).toBe('Registro alterado')
})
