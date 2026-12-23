import { expect, test } from 'vitest'
import { formatoDe, TAMANHO_MAXIMO, validarArquivo } from '../src/anexoForm'

test('o formato vem da extensão, em maiúsculas ou minúsculas', () => {
  expect(formatoDe('contrato.PDF')).toBe('application/pdf')
  expect(formatoDe('foto.jpg')).toBe('image/jpeg')
  expect(formatoDe('foto.jpeg')).toBe('image/jpeg')
  expect(formatoDe('tela.png')).toBe('image/png')
  expect(formatoDe('planilha.xlsx')).toBeNull()
  expect(formatoDe('sem-extensao')).toBeNull()
})

test('aceita um arquivo no limite de tamanho', () => {
  expect(validarArquivo({ name: 'aso.pdf', size: TAMANHO_MAXIMO })).toBeNull()
})

test('recusa o que a API recusaria', () => {
  expect(validarArquivo(undefined)).toBe('Escolha um arquivo.')
  expect(validarArquivo({ name: `${'a'.repeat(147)}.pdf`, size: 1 })).toMatch('150 caracteres')
  expect(validarArquivo({ name: 'a.docx', size: 1 })).toMatch('PDF, JPEG ou PNG')
  expect(validarArquivo({ name: 'a.pdf', size: 0 })).toBe('O arquivo está vazio.')
  expect(validarArquivo({ name: 'a.pdf', size: TAMANHO_MAXIMO + 1 })).toMatch('3 MB')
})
