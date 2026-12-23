import { useId, useRef, useState } from 'react'
import { BOTAO, BOTAO_SECUNDARIO, FOCO } from '../estilos'

type Props = {
  botao: string // o nome do botão que abre a pergunta
  pergunta: string
  sim: string
  nao?: string // quando "Cancelar" confundiria, como em cancelar um pedido
  enviando: boolean
  // Chamado antes de abrir: false mantém fechado (há algo a corrigir)
  antes?: () => boolean
  aoConfirmar: () => void
  className?: string
}

// Ação que pede confirmação na própria página
export default function Confirmacao({ botao, pergunta, sim, nao = 'Cancelar', enviando, antes, aoConfirmar, className = BOTAO }: Props) {
  const [aberta, setAberta] = useState(false)
  const gatilho = useRef<HTMLButtonElement>(null)
  const idPergunta = useId()

  return (
    <div className="space-y-3">
      <button
        ref={gatilho}
        type="button"
        aria-expanded={aberta}
        aria-disabled={enviando}
        onClick={() => setAberta(!antes || antes())}
        className={`${className} ${FOCO}`}
      >
        {botao}
      </button>
      {aberta && (
        <div role="group" aria-labelledby={idPergunta} className="space-y-3">
          <p id={idPergunta}>{pergunta}</p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              aria-disabled={enviando}
              onClick={() => {
                setAberta(false)
                aoConfirmar()
              }}
              className={`${BOTAO} ${FOCO}`}
            >
              {sim}
            </button>
            {/* O foco começa na opção que não muda nada */}
            <button
              type="button"
              autoFocus
              onClick={() => {
                setAberta(false)
                gatilho.current?.focus()
              }}
              className={`${BOTAO_SECUNDARIO} ${FOCO}`}
            >
              {nao}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
