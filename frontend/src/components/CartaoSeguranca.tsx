import type { ReactNode } from 'react'
import { CARTAO } from '../estilos'

type Props = {
  id: string
  titulo: string
  subtitulo: string
  // Situação, ao lado do título
  etiqueta?: ReactNode
  children?: ReactNode
}

// Um assunto da tela "Senha e segurança"
export default function CartaoSeguranca({ id, titulo, subtitulo, etiqueta, children }: Props) {
  return (
    <section aria-labelledby={id} className={`${CARTAO} space-y-5 p-5 sm:p-6`}>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={id} className="text-xl font-semibold">
            {titulo}
          </h2>
          {etiqueta}
        </div>
        <p className="mt-1 text-suave">{subtitulo}</p>
      </div>
      {children}
    </section>
  )
}
