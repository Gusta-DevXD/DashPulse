import { BOTAO, ERRO, FOCO } from '../estilos'

// Erro ao carregar, com a opção de tentar de novo
export default function Falha({ mensagem, aoTentar }: { mensagem: string; aoTentar: () => void }) {
  return (
    <div className="space-y-4">
      <p role="alert" className={ERRO}>
        {mensagem}
      </p>
      <button type="button" onClick={aoTentar} className={`${BOTAO} ${FOCO}`}>
        Tentar novamente
      </button>
    </div>
  )
}
