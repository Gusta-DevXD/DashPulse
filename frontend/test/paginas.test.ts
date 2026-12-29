import { expect, test } from 'vitest'
import type { Perfil } from '../src/api/api'
import { paginasDe } from '../src/paginas'

const nomes = (perfil: Perfil) => paginasDe(perfil).map((pagina) => pagina.nome)

test('o financeiro vê pendências, cargos, colaboradores e os vales', () => {
  expect(nomes('FINANCEIRO')).toEqual(['Início', 'Pendências', 'Colaboradores', 'Cargos', 'Meu ponto', 'Vales', 'Tipos de vale', 'Meus dados', 'Minhas solicitações', 'Trocar senha', 'Segundo fator'])
})

test('o gestor também vê as reuniões, as férias, os afastamentos e as faltas', () => {
  expect(nomes('GESTOR')).toEqual(['Início', 'Pendências', 'Reuniões', 'Colaboradores', 'Cargos', 'Férias e afastamentos', 'Faltas', 'Espelho de ponto', 'Meu ponto', 'Feriados', 'Meus dados', 'Minhas solicitações', 'Trocar senha', 'Segundo fator'])
})

test('o RH também vê os exames', () => {
  expect(nomes('RH')).toEqual([
    'Início', 'Pendências', 'Reuniões', 'Colaboradores', 'Cargos', 'Exames e ASO', 'Férias e afastamentos', 'Solicitações', 'Faltas',
    'Espelho de ponto', 'Meu ponto', 'Marcações', 'Horários', 'Feriados', 'Vales', 'Tipos de vale', 'Meus dados', 'Minhas solicitações', 'Trocar senha', 'Segundo fator',
  ])
})

test('só o administrador vê os usuários', () => {
  expect(nomes('ADMIN')).toEqual([
    'Início', 'Pendências', 'Reuniões', 'Colaboradores', 'Cargos', 'Exames e ASO', 'Férias e afastamentos', 'Solicitações', 'Faltas',
    'Espelho de ponto', 'Meu ponto', 'Marcações', 'Horários', 'Feriados', 'Vales', 'Tipos de vale', 'Usuários', 'Meus dados', 'Minhas solicitações', 'Trocar senha', 'Segundo fator',
  ])
})

test('o funcionário só vê as telas dos próprios dados', () => {
  expect(nomes('FUNCIONARIO')).toEqual(['Início', 'Meu ponto', 'Meus dados', 'Minhas solicitações', 'Trocar senha', 'Segundo fator'])
})
