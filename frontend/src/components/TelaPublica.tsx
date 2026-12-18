import type { ReactNode } from 'react'
import { CARTAO, FUNDO } from '../estilos'

// Moldura das telas de quem não está logado
export default function TelaPublica({ subtitulo, children }: { subtitulo: string; children: ReactNode }) {
  return (
    <main className={`${FUNDO} grid place-items-center p-6`}>
      <div className={`${CARTAO} w-full max-w-sm p-6 sm:p-8`}>
        <h1 className="text-3xl font-semibold text-principal">DashPulse</h1>
        <p className="mt-2 text-suave">{subtitulo}</p>
        {children}
      </div>
    </main>
  )
}
