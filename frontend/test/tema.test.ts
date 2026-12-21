import { afterEach, expect, test, vi } from 'vitest'
import { escolherTema, temaEfetivo, temaSalvo } from '../src/tema'

// O teste roda sem navegador: o armazenamento e o <html> são de mentira
function navegador(inicial?: string) {
  const guardado = new Map(inicial ? [['tema', inicial]] : [])
  const dataset: Record<string, string> = {}
  vi.stubGlobal('localStorage', {
    getItem: (chave: string) => guardado.get(chave) ?? null,
    setItem: (chave: string, valor: string) => guardado.set(chave, valor),
  })
  vi.stubGlobal('document', { documentElement: { dataset } })
  return dataset
}

afterEach(() => vi.unstubAllGlobals())

test('sem escolha, ou com valor estranho, fica no automático', () => {
  navegador()
  expect(temaSalvo()).toBe('auto')
  navegador('roxo')
  expect(temaSalvo()).toBe('auto')
})

test('a escolha vale na hora e fica guardada', () => {
  const html = navegador()
  escolherTema('escuro')
  expect(html.tema).toBe('escuro')
  expect(temaSalvo()).toBe('escuro')
})

test('com o armazenamento bloqueado, a tela muda mesmo assim', () => {
  const html = navegador()
  vi.stubGlobal('localStorage', undefined)
  expect(temaSalvo()).toBe('auto')
  escolherTema('claro')
  expect(html.tema).toBe('claro')
})

test('o tema efetivo é a escolha ou, no automático, o do sistema', () => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) })
  expect(temaEfetivo('auto')).toBe('escuro')
  expect(temaEfetivo('claro')).toBe('claro')
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) })
  expect(temaEfetivo('auto')).toBe('claro')
  expect(temaEfetivo('escuro')).toBe('escuro')
})
