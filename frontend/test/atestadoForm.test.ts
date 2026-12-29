import { afterEach, expect, test, vi } from 'vitest'
import { TAMANHO_MAXIMO } from '../src/anexoForm'
import { prepararArquivo, validarAtestado } from '../src/atestadoForm'
import { medidasReduzidas, nomeEmJpeg } from '../src/fotos'

const HOJE = '2026-12-29'
const PDF = { name: 'atestado.pdf', size: 1000 }
const datas = { inicio: '2026-12-28', fim: '2026-12-30' }

afterEach(() => vi.unstubAllGlobals())

test('aceita o atestado que começou até hoje, mesmo que termine depois', () => {
  expect(validarAtestado(datas, PDF, HOJE)).toEqual({})
  expect(validarAtestado({ inicio: HOJE, fim: HOJE }, PDF, HOJE)).toEqual({})
})

test('aponta tudo o que falta, na ordem dos campos', () => {
  expect(Object.keys(validarAtestado({ inicio: '', fim: '' }, undefined, HOJE))).toEqual(['inicio', 'fim', 'arquivo'])
})

test('limita as datas como a API', () => {
  const erros = (inicio: string, fim: string) => validarAtestado({ inicio, fim }, PDF, HOJE)
  expect(erros('2026-12-30', '2026-12-30').inicio).toContain('depois de hoje')
  expect(erros('2026-09-30', '2026-10-01')).toEqual({}) // 90 dias atrás ainda vale
  expect(erros('2026-09-29', '2026-10-01').inicio).toContain('90 dias')
  expect(erros('2026-12-28', '2026-12-27').fim).toContain('antes do primeiro')
  expect(erros('2026-12-01', '2027-05-29')).toEqual({}) // 180 dias
  expect(erros('2026-12-01', '2027-05-30').fim).toContain('180 dias')
})

test('o limite de 3 MB vale para o PDF, não para a foto, que ainda vai ser reduzida', () => {
  expect(validarAtestado(datas, { name: 'a.pdf', size: TAMANHO_MAXIMO + 1 }, HOJE).arquivo).toContain('3 MB')
  expect(validarAtestado(datas, { name: 'foto.JPG', size: TAMANHO_MAXIMO * 4 }, HOJE)).toEqual({})
  expect(validarAtestado(datas, { name: 'foto.heic', size: 1 }, HOJE).arquivo).toContain('PDF, JPEG ou PNG')
})

test('reduz a foto na mesma proporção, sem aumentar a pequena', () => {
  expect(medidasReduzidas(4000, 3000)).toEqual({ largura: 2000, altura: 1500 })
  expect(medidasReduzidas(3000, 4000)).toEqual({ largura: 1500, altura: 2000 })
  expect(medidasReduzidas(800, 600)).toEqual({ largura: 800, altura: 600 })
  expect(medidasReduzidas(10000, 1)).toEqual({ largura: 2000, altura: 1 })
})

test('a foto refeita leva a extensão do JPEG', () => {
  expect(nomeEmJpeg('meu.atestado.PNG')).toBe('meu.atestado.jpg')
  expect(nomeEmJpeg('foto.jpeg')).toBe('foto.jpg')
})

test('o PDF vai como está; a foto que não abre vai a original, se couber', async () => {
  vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('imagem inválida')))
  const arquivo = (nome: string, tamanho: number) => new File([new Uint8Array(tamanho)], nome)
  const pdf = arquivo('a.pdf', 10)
  const foto = arquivo('a.jpg', 10)
  expect(await prepararArquivo(pdf)).toBe(pdf)
  expect(await prepararArquivo(foto)).toBe(foto)
  expect(await prepararArquivo(arquivo('a.jpg', TAMANHO_MAXIMO + 1))).toBeNull()
})
