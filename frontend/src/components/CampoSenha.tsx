import { useState, type ChangeEvent, type Ref } from 'react'
import { FOCO } from '../estilos'
import Campo from './Campo'

// Olho aberto: mostrar a senha. Olho riscado: ocultar
function IconeOlho({ riscado }: { riscado: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {riscado && <path d="M4 4l16 16" />}
    </svg>
  )
}

type Props = {
  id: string
  rotulo: string
  valor: string
  aoMudar: (valor: string) => void
  autoComplete: 'current-password' | 'new-password'
  erro?: string | undefined
  dica?: string
  ref?: Ref<HTMLInputElement>
}

// Campo de senha com o botão de mostrar o que foi digitado
export default function CampoSenha({ id, rotulo, valor, aoMudar, autoComplete, erro, dica, ref }: Props) {
  const [mostrar, setMostrar] = useState(false)
  const nomeDoBotao = mostrar ? 'Ocultar senha' : 'Mostrar senha'

  return (
    <Campo id={id} rotulo={rotulo} erro={erro} {...(dica ? { dica } : {})}>
      {(a) => (
        <div className="relative">
          <input
            {...a}
            ref={ref}
            name={id}
            type={mostrar ? 'text' : 'password'}
            autoComplete={autoComplete}
            value={valor}
            onChange={(e: ChangeEvent<HTMLInputElement>) => aoMudar(e.target.value)}
            className={`${a.className} pr-12`}
          />
          {/* Só ícone na tela: o nome do botão para o leitor de tela vem do aria-label */}
          <button
            type="button"
            onClick={() => setMostrar(!mostrar)}
            aria-controls={id}
            aria-label={nomeDoBotao}
            title={nomeDoBotao}
            className={`absolute top-0 right-0 grid size-11 cursor-pointer place-items-center rounded-md ${FOCO}`}
          >
            <IconeOlho riscado={mostrar} />
          </button>
        </div>
      )}
    </Campo>
  )
}
