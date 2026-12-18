import { expect, test } from 'vitest'
import { consultaDe, enderecoDe, filtroDe } from '../src/filtroColaboradores'

const de = (texto: string) => filtroDe(new URLSearchParams(texto))

test('sem nada no endereço, mostra os ativos da primeira página', () => {
  expect(de('')).toEqual({ nome: '', situacao: 'ativos', pagina: 1 })
  expect(String(consultaDe(de('')))).toBe('pagina=1&porPagina=20&ativo=true')
  expect(enderecoDe(de(''))).toBe('')
})

test('leva o filtro para o endereço e para a API', () => {
  const filtro = de('nome=Ana&situacao=inativos&pagina=3')
  expect(enderecoDe(filtro)).toBe('?nome=Ana&situacao=inativos&pagina=3')
  expect(String(consultaDe(filtro))).toBe('pagina=3&porPagina=20&nome=Ana&ativo=false')
  expect(consultaDe(de('situacao=todos')).has('ativo')).toBe(false)
})

test('ignora valores inválidos no endereço', () => {
  for (const texto of ['situacao=x&pagina=0', 'pagina=-1', 'pagina=1.5', 'pagina=abc']) {
    expect(de(texto)).toEqual({ nome: '', situacao: 'ativos', pagina: 1 })
  }
})
