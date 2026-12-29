// Toda foto é refeita no navegador antes do envio: ocupa menos espaço e perde os dados
// escondidos nela, como o lugar onde foi tirada

const LADO_MAXIMO = 2000 // pixels: suficiente para ler um atestado
const QUALIDADE = 0.85

// As medidas novas, na mesma proporção. Foto pequena não aumenta
export function medidasReduzidas(largura: number, altura: number) {
  const escala = Math.min(1, LADO_MAXIMO / Math.max(largura, altura))
  return { largura: Math.max(1, Math.round(largura * escala)), altura: Math.max(1, Math.round(altura * escala)) }
}

// A foto refeita é sempre JPEG, e a API confere se a extensão combina com o conteúdo
export const nomeEmJpeg = (nome: string) => nome.replace(/\.[^.]*$/, '.jpg')

// null: o navegador não conseguiu abrir a imagem
export async function reduzirFoto(foto: File): Promise<File | null> {
  try {
    // "from-image" deixa em pé a foto tirada com o celular virado
    const imagem = await createImageBitmap(foto, { imageOrientation: 'from-image' })
    const { largura, altura } = medidasReduzidas(imagem.width, imagem.height)
    const tela = document.createElement('canvas')
    tela.width = largura
    tela.height = altura
    const desenho = tela.getContext('2d')!
    desenho.fillStyle = 'white' // JPEG não tem transparência: sem o fundo, ela viraria preto
    desenho.fillRect(0, 0, largura, altura)
    desenho.imageSmoothingQuality = 'high'
    desenho.drawImage(imagem, 0, 0, largura, altura)
    imagem.close()

    const conteudo = await new Promise<Blob | null>((pronto) => tela.toBlob(pronto, 'image/jpeg', QUALIDADE))
    return conteudo && new File([conteudo], nomeEmJpeg(foto.name), { type: 'image/jpeg' })
  } catch {
    return null
  }
}
