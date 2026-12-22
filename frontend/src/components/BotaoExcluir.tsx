import { useRef, useState } from 'react'
import { BOTAO_PERIGO, BOTAO_SECUNDARIO, FOCO } from '../estilos'

// Excluir em dois passos, na própria linha. "item" diz o que será apagado, para o leitor de tela
export default function BotaoExcluir({ item, aoConfirmar }: { item: string; aoConfirmar: () => void | Promise<void> }) {
  const [confirmando, setConfirmando] = useState(false)
  // Marcado pelo Cancelar: quando o "Excluir" volta à tela, recebe o foco (senão ele cairia no body)
  const cancelou = useRef(false)
  const devolverFoco = (botao: HTMLButtonElement | null) => {
    if (botao && cancelou.current) {
      cancelou.current = false
      botao.focus()
    }
  }

  if (!confirmando) {
    return (
      <button ref={devolverFoco} type="button" onClick={() => setConfirmando(true)} aria-label={`Excluir ${item}`} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
        Excluir
      </button>
    )
  }
  return (
    <span role="group" aria-label={`Confirmar a exclusão de ${item}`} className="inline-flex gap-2">
      <button type="button" onClick={aoConfirmar} className={`${BOTAO_PERIGO} ${FOCO}`}>
        Confirmar
      </button>
      {/* O foco começa na opção que não apaga nada */}
      <button
        type="button"
        autoFocus
        onClick={() => {
          cancelou.current = true
          setConfirmando(false)
        }}
        className={`${BOTAO_SECUNDARIO} ${FOCO}`}
      >
        Cancelar
      </button>
    </span>
  )
}
