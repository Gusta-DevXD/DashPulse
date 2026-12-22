import type { ReactNode } from 'react'
import { CAMPO, ERRO, FOCO } from '../estilos'

type Atributos = {
  id: string
  className: string
  'aria-invalid': true | undefined
  'aria-describedby': string | undefined
}

type Props = {
  id: string
  rotulo: string
  erro?: string | undefined
  dica?: string
  // id de um texto de fora do campo que também o descreve, como a instrução de um grupo de campos
  descricao?: string
  children: (atributos: Atributos) => ReactNode
}

// Rótulo, dica e erro de um campo. Quem usa escolhe o controle (input, textarea, select)
// e repassa os atributos, que ligam o erro e a dica a ele para o leitor de tela
export default function Campo({ id, rotulo, erro, dica, descricao, children }: Props) {
  const descricoes = [descricao, dica && `dica-${id}`, erro && `erro-${id}`].filter(Boolean).join(' ')
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-medium">
        {rotulo}
      </label>
      {children({
        id,
        className: `${CAMPO} ${FOCO}`,
        'aria-invalid': erro ? true : undefined,
        'aria-describedby': descricoes || undefined,
      })}
      {dica && (
        <p id={`dica-${id}`} className="text-sm text-suave">
          {dica}
        </p>
      )}
      {erro && (
        <p id={`erro-${id}`} className={ERRO}>
          {erro}
        </p>
      )}
    </div>
  )
}
