import { FOCO } from '../estilos'

const DESENHO = { anterior: 'M15 18l-6-6 6-6', seguinte: 'M9 18l6-6-6-6' }

// Botão de ir para o mês ou a semana ao lado. O rótulo diz para onde
export default function BotaoSeta({ sentido, rotulo, aoClicar }: { sentido: keyof typeof DESENHO; rotulo: string; aoClicar: () => void }) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={rotulo}
      onClick={aoClicar}
      className={`inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-borda hover:bg-texto/5 ${FOCO}`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d={DESENHO[sentido]} />
      </svg>
    </button>
  )
}
