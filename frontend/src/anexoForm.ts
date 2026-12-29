// Checagem antes do envio, para não subir à toa. A API repete e ainda confere o conteúdo
export const TAMANHO_MAXIMO = 3 * 1024 * 1024

const FORMATOS: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
}

// Para o "accept" do campo: a janela de arquivos já filtra
export const EXTENSOES = Object.keys(FORMATOS).join(',')

// Pela extensão: o tipo que o navegador informa às vezes vem vazio no Windows
export const formatoDe = (nome: string) => FORMATOS[nome.slice(nome.lastIndexOf('.')).toLowerCase()] ?? null

// null: pode enviar. O atestado passa outro limite para as fotos, que são reduzidas antes do envio
export function validarArquivo(arquivo: { name: string; size: number } | undefined, maximo = TAMANHO_MAXIMO): string | null {
  if (!arquivo) return 'Escolha um arquivo.'
  if (arquivo.name.length > 150) return 'O nome do arquivo deve ter no máximo 150 caracteres.'
  if (!formatoDe(arquivo.name)) return 'Envie um arquivo PDF, JPEG ou PNG.'
  if (arquivo.size === 0) return 'O arquivo está vazio.'
  if (arquivo.size > maximo) return 'O arquivo deve ter no máximo 3 MB.'
  return null
}
