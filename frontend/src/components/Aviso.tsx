import { FOCO } from '../estilos'

// Fora do componente, a função é sempre a mesma: o foco vai para o aviso uma vez só
const focar = (elemento: HTMLElement | null) => elemento?.focus()

// Confirmação de uma ação. Recebe o foco, para o leitor de tela ler
export default function Aviso({ texto }: { texto: string }) {
  return (
    <p ref={focar} tabIndex={-1} role="status" className={`rounded-md border border-principal bg-principal-fraca p-3 ${FOCO}`}>
      {texto}
    </p>
  )
}
