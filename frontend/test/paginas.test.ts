import { expect, test } from 'vitest'
import type { Perfil } from '../src/api/api'
import { paginasDe } from '../src/paginas'

const nomes = (perfil: Perfil) => paginasDe(perfil).map((pagina) => pagina.nome)

test('quem consulta vê cargos e colaboradores', () => {
  for (const perfil of ['FINANCEIRO', 'GESTOR'] as const) {
    expect(nomes(perfil)).toEqual(['Início', 'Colaboradores', 'Cargos', 'Trocar senha'])
  }
})

test('o RH também vê os exames', () => {
  expect(nomes('RH')).toEqual(['Início', 'Colaboradores', 'Cargos', 'Exames e ASO', 'Trocar senha'])
})

test('só o administrador vê os usuários', () => {
  expect(nomes('ADMIN')).toEqual(['Início', 'Colaboradores', 'Cargos', 'Exames e ASO', 'Usuários', 'Trocar senha'])
})

test('o funcionário vê só o início e a própria senha', () => {
  expect(nomes('FUNCIONARIO')).toEqual(['Início', 'Trocar senha'])
})
