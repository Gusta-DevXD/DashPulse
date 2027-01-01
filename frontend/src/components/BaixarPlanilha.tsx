import { useState } from 'react'
import { ApiError } from '../api/api'
import { BOTAO_SECUNDARIO, ERRO, FOCO } from '../estilos'
import { baixarPlanilha, type Planilha } from '../planilhaHoras'

type Props = {
  rotulo: string
  quem?: string // de quem é a planilha: só o leitor de tela lê, para não confundir os botões
  montar: () => Promise<Planilha | null> // null: não há ninguém para incluir
}

// Botão que monta a planilha de horas e a entrega como download
export default function BaixarPlanilha({ rotulo, quem, montar }: Props) {
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState('')

  async function baixar() {
    if (gerando) return
    setGerando(true)
    setErro('')
    try {
      const planilha = await montar()
      if (planilha) await baixarPlanilha(planilha)
      else setErro('Nenhum colaborador para incluir neste mês.')
    } catch (falha) {
      // Fora da API, o comum é a página aberta ser de uma versão antiga do site, sem a biblioteca de hoje
      setErro(falha instanceof ApiError ? falha.message : 'Não foi possível gerar a planilha. Recarregue a página e tente novamente.')
    }
    setGerando(false)
  }

  return (
    <div className="space-y-2">
      <button type="button" aria-disabled={gerando} onClick={baixar} className={`${BOTAO_SECUNDARIO} aria-disabled:cursor-wait aria-disabled:opacity-70 ${FOCO}`}>
        {gerando ? 'Gerando…' : rotulo}
        {quem && <span className="sr-only"> de {quem}</span>}
      </button>
      <p role="alert" className={`${ERRO} empty:hidden`}>
        {erro}
      </p>
    </div>
  )
}
