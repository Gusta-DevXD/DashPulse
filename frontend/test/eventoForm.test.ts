import { expect, test } from 'vitest'
import type { Evento } from '../src/api/eventos'
import { camposDe, EVENTO_VAZIO, filtrarPessoas, podeMexer, validarEvento, type CamposEvento } from '../src/eventoForm'

const CAMPOS: CamposEvento = {
  titulo: ' Planejamento ', data: '2026-12-15', horaInicio: '09:00', horaFim: '10:30', local: ' Sala 1 ', descricao: ' ', participantes: [2, 5],
}
// Reunião marcada pelo usuário 10
const EVENTO: Evento = {
  id: 1, titulo: 'Planejamento', data: '2026-12-15', horaInicio: '09:00', horaFim: '10:30', local: null, descricao: 'Pauta',
  criadoPor: { id: 10, nome: 'gestor@empresa.com' }, participantes: [{ id: 2, nome: 'Ana' }, { id: 5, nome: 'Bruno' }],
}

test('converte o que foi preenchido para o formato da API', () => {
  const { erros, dados } = validarEvento(CAMPOS)
  expect(erros).toEqual({})
  expect(dados).toEqual({
    titulo: 'Planejamento', data: '2026-12-15', horaInicio: '09:00', horaFim: '10:30', local: 'Sala 1', descricao: null, participantes: [2, 5],
  })
})

test('aponta os campos vazios, na ordem do formulário', () => {
  expect(Object.keys(validarEvento(EVENTO_VAZIO).erros)).toEqual(['titulo', 'data', 'horaInicio', 'horaFim', 'participantes'])
})

test('o fim precisa ser depois do início', () => {
  for (const horaFim of ['09:00', '08:59']) {
    expect(validarEvento({ ...CAMPOS, horaFim }).erros).toEqual({ horaFim: 'A hora de fim deve ser depois da hora de início.' })
  }
})

test('recusa textos longos demais e convidados fora do limite', () => {
  const { erros } = validarEvento({
    ...CAMPOS, titulo: 'a'.repeat(121), local: 'a'.repeat(121), descricao: 'a'.repeat(1001), participantes: Array.from({ length: 101 }, (_, i) => i + 1),
  })
  expect(erros).toEqual({
    titulo: 'O título deve ter no máximo 120 caracteres.',
    local: 'O local deve ter no máximo 120 caracteres.',
    descricao: 'A descrição deve ter no máximo 1000 caracteres.',
    participantes: 'A reunião pode ter no máximo 100 convidados.',
  })
  expect(validarEvento({ ...CAMPOS, titulo: '   ' }).erros).toEqual({ titulo: 'Informe o título da reunião.' })
})

test('na edição, o que falta aparece em branco e os convidados vêm marcados', () => {
  expect(camposDe(EVENTO)).toEqual({
    titulo: 'Planejamento', data: '2026-12-15', horaInicio: '09:00', horaFim: '10:30', local: '', descricao: 'Pauta', participantes: [2, 5],
  })
})

test('ADMIN e RH alteram qualquer reunião; o GESTOR, só a que marcou', () => {
  expect(podeMexer(EVENTO, { id: 1, email: 'admin@empresa.com', perfil: 'ADMIN' })).toBe(true)
  expect(podeMexer(EVENTO, { id: 2, email: 'rh@empresa.com', perfil: 'RH' })).toBe(true)
  expect(podeMexer(EVENTO, { id: 10, email: 'gestor@empresa.com', perfil: 'GESTOR' })).toBe(true)
  expect(podeMexer(EVENTO, { id: 11, email: 'outro@empresa.com', perfil: 'GESTOR' })).toBe(false)
})

test('a busca de convidados ignora maiúsculas e acentos', () => {
  const pessoas = [{ id: 1, nome: 'João Silva' }, { id: 2, nome: 'Ana Souza' }, { id: 3, nome: 'joana@empresa.com' }]
  expect(filtrarPessoas(pessoas, 'JOA').map((p) => p.id)).toEqual([1, 3])
  expect(filtrarPessoas(pessoas, ' souza ').map((p) => p.id)).toEqual([2])
  expect(filtrarPessoas(pessoas, '')).toEqual(pessoas)
  expect(filtrarPessoas(pessoas, 'Zé')).toEqual([])
})
