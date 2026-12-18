import { expect, test } from 'vitest'
import type { Perfil } from '../src/api/api'
import { paginasDe } from '../src/paginas'

const nomes = (perfil: Perfil) => paginasDe(perfil).map((pagina) => pagina.nome)

test('quem consulta vê todas as telas', () => {
  for (const perfil of ['ADMIN', 'RH', 'FINANCEIRO', 'GESTOR'] as const) {
    expect(nomes(perfil)).toEqual(['Início', 'Colaboradores', 'Cargos'])
  }
})

test('o funcionário vê só o início', () => {
  expect(nomes('FUNCIONARIO')).toEqual(['Início'])
})
