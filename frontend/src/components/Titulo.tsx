import type { ReactNode } from 'react'

type Props = {
  titulo: string
  subtitulo: string
  id?: string
  // Ação principal da tela, à direita
  children?: ReactNode
}

// Título das telas, com uma frase curta sobre o que há nela
export default function Titulo({ titulo, subtitulo, id, children }: Props) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 id={id} className="text-3xl font-semibold">
          {titulo}
        </h1>
        <p className="mt-1 wrap-anywhere text-suave">{subtitulo}</p>
      </div>
      {children}
    </div>
  )
}
