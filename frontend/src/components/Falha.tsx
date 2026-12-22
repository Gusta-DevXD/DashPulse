import { BOTAO, ERRO, FOCO } from '../estilos'

// Erro ao carregar. Sem "aoTentar", não há botão: é para a recusa que não muda ao repetir
export default function Falha({ mensagem, aoTentar }: { mensagem: string; aoTentar?: () => void }) {
  return (
    <div className="space-y-4">
      <p role="alert" className={ERRO}>
        {mensagem}
      </p>
      {aoTentar && (
        <button type="button" onClick={aoTentar} className={`${BOTAO} ${FOCO}`}>
          Tentar novamente
        </button>
      )}
    </div>
  )
}
