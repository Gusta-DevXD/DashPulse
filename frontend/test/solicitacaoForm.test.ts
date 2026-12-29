import { expect, test } from 'vitest'
import type { MinhaSolicitacao, SolicitacaoDaEquipe } from '../src/api/solicitacoes'
import { diasDoPedido, erroDoMotivo, PEDIDO_VAZIO, respostasNovas, textoAResponder, textoDoPeriodo, validarPedido } from '../src/solicitacaoForm'

const HOJE = '2026-12-23'
const campos = { inicio: '2027-02-01', fim: '2027-02-10', observacao: '  Viagem  ' }

test('envia o pedido com a observação sem espaços nas pontas', () => {
  expect(validarPedido(campos, HOJE)).toEqual({ erros: {}, dados: { inicio: '2027-02-01', fim: '2027-02-10', observacao: 'Viagem' } })
  expect(validarPedido({ ...campos, observacao: '  ' }, HOJE).dados.observacao).toBeNull()
})

test('aponta as datas que faltam, passadas ou trocadas', () => {
  expect(Object.keys(validarPedido(PEDIDO_VAZIO, HOJE).erros)).toEqual(['inicio', 'fim'])
  expect(validarPedido({ ...campos, inicio: '2026-12-22' }, HOJE).erros.inicio).toContain('antes de hoje')
  expect(validarPedido({ ...campos, inicio: HOJE }, HOJE).erros).toEqual({}) // hoje ainda vale
  expect(validarPedido({ ...campos, fim: '2027-01-31' }, HOJE).erros.fim).toContain('antes do início')
})

test('limita a observação e exige o motivo da recusa', () => {
  expect(validarPedido({ ...campos, observacao: 'a'.repeat(501) }, HOJE).erros.observacao).toBeDefined()
  expect(erroDoMotivo('  ')).toBe('Informe o motivo da recusa.')
  expect(erroDoMotivo('a'.repeat(501))).toContain('500')
  expect(erroDoMotivo('Fechamento do mês')).toBeUndefined()
})

test('conta os dias com o primeiro e o último, também na virada do ano', () => {
  expect(diasDoPedido({ inicio: '2026-12-28', fim: '2027-01-06' })).toBe(10)
  expect(diasDoPedido({ inicio: '2027-02-01', fim: '2027-02-01' })).toBe(1)
  expect(diasDoPedido({ inicio: '2027-02-01', fim: '' })).toBeUndefined()
  expect(diasDoPedido({ inicio: '2027-02-02', fim: '2027-02-01' })).toBeUndefined()
})

test('no Início, só as respostas ainda não vistas', () => {
  const pedido = (id: number, status: string, nova: boolean) => ({ id, status, nova, inicio: '2027-02-01', fim: '2027-02-10' }) as MinhaSolicitacao
  expect(respostasNovas([pedido(1, 'APROVADA', true), pedido(2, 'RECUSADA', true), pedido(3, 'APROVADA', false), pedido(4, 'ABERTA', false)])).toEqual([
    { id: 1, texto: 'Seu pedido de férias de 01/02/2027 a 10/02/2027 foi aprovado.' },
    { id: 2, texto: 'Seu pedido de férias de 01/02/2027 a 10/02/2027 foi recusado.' },
  ])
})

test('no Início, a resposta do atestado fala em atestado, e um dia só não repete a data', () => {
  const atestado = { id: 5, tipo: 'ATESTADO', status: 'RECUSADA', nova: true, inicio: '2026-12-28', fim: '2026-12-28' } as MinhaSolicitacao
  expect(respostasNovas([atestado])[0]?.texto).toBe('Seu atestado de 28/12/2026 foi recusado.')
  expect(textoDoPeriodo({ inicio: '2026-12-28', fim: '2026-12-30' })).toBe('28/12/2026 a 30/12/2026')
})

test('o próprio pedido não conta entre os que faltam responder', () => {
  const aberta = (propria: boolean) => ({ propria }) as SolicitacaoDaEquipe
  expect(textoAResponder([])).toBeUndefined()
  expect(textoAResponder([aberta(true)])).toBeUndefined()
  expect(textoAResponder([aberta(true), aberta(false)])).toBe('1 solicitação espera resposta.')
  expect(textoAResponder([aberta(false), aberta(false)])).toBe('2 solicitações esperam resposta.')
})
