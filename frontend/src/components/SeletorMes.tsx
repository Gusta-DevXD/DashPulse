import { useState } from 'react'
import { FOCO } from '../estilos'
import { ehMes, somarMes } from '../tempo'
import Campo from './Campo'

// O navegador tem o seletor de mês? O Firefox de computador mostra um campo de texto no lugar
const temSeletorNativo = (() => {
  const campo = document.createElement('input')
  campo.type = 'month'
  return campo.type === 'month'
})()

const BOTAO_SETA = `inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-borda hover:bg-texto/5 ${FOCO}`
const SETA = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

// Escolha do mês: o campo e os botões de mês anterior e seguinte.
// Só repassa um mês completo; enquanto a pessoa digita, o texto fica guardado aqui
export default function SeletorMes({ valor, aoMudar }: { valor: string; aoMudar: (mes: string) => void }) {
  const [texto, setTexto] = useState(valor)
  const [ultimo, setUltimo] = useState(valor)
  // Quando o mês muda por fora (pelos botões ou pelo endereço), o campo acompanha
  if (valor !== ultimo) {
    setUltimo(valor)
    setTexto(valor)
  }

  function digitar(novo: string) {
    setTexto(novo)
    if (ehMes(novo)) aoMudar(novo)
  }

  return (
    <Campo id="mes" rotulo="Mês" dica={temSeletorNativo ? undefined : 'Ano e mês, como 2026-12.'}>
      {(a) => (
        <div className="flex gap-2">
          <button type="button" aria-label="Mês anterior" title="Mês anterior" onClick={() => aoMudar(somarMes(valor, -1))} className={BOTAO_SETA}>
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" {...SETA}>
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          {/* Ao sair do campo com um mês incompleto, volta a mostrar o mês escolhido */}
          <input
            {...a}
            type="month"
            value={texto}
            onChange={(e) => digitar(e.target.value)}
            onBlur={() => setTexto(valor)}
            className={`${a.className} min-w-0`}
          />
          <button type="button" aria-label="Mês seguinte" title="Mês seguinte" onClick={() => aoMudar(somarMes(valor, 1))} className={BOTAO_SETA}>
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" {...SETA}>
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>
      )}
    </Campo>
  )
}
