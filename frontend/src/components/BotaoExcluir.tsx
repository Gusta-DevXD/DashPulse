import { useState } from 'react'
import { BOTAO_PERIGO, BOTAO_SECUNDARIO, FOCO } from '../estilos'

// Excluir em dois passos, na própria linha. "item" diz o que será apagado, para o leitor de tela
export default function BotaoExcluir({ item, aoConfirmar }: { item: string; aoConfirmar: () => void | Promise<void> }) {
  const [confirmando, setConfirmando] = useState(false)
  if (!confirmando) {
    return (
      <button type="button" onClick={() => setConfirmando(true)} aria-label={`Excluir ${item}`} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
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
      <button type="button" autoFocus onClick={() => setConfirmando(false)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
        Cancelar
      </button>
    </span>
  )
}
