import { expect, test } from 'vitest'
import type { Perfil } from '../src/api/api'
import { paginasDe } from '../src/paginas'

const nomes = (perfil: Perfil) => paginasDe(perfil).map((pagina) => pagina.nome)

test('o financeiro vê pendências, cargos e colaboradores', () => {
  expect(nomes('FINANCEIRO')).toEqual(['Início', 'Pendências', 'Colaboradores', 'Cargos', 'Trocar senha'])
})

test('o gestor também vê as férias, os afastamentos e as faltas', () => {
  expect(nomes('GESTOR')).toEqual(['Início', 'Pendências', 'Colaboradores', 'Cargos', 'Férias e afastamentos', 'Faltas', 'Trocar senha'])
})

test('o RH também vê os exames', () => {
  expect(nomes('RH')).toEqual(['Início', 'Pendências', 'Colaboradores', 'Cargos', 'Exames e ASO', 'Férias e afastamentos', 'Faltas', 'Trocar senha'])
})

test('só o administrador vê os usuários', () => {
  expect(nomes('ADMIN')).toEqual([
    'Início', 'Pendências', 'Colaboradores', 'Cargos', 'Exames e ASO', 'Férias e afastamentos', 'Faltas', 'Usuários', 'Trocar senha',
  ])
})

test('o funcionário vê só o início e a própria senha', () => {
  expect(nomes('FUNCIONARIO')).toEqual(['Início', 'Trocar senha'])
})
