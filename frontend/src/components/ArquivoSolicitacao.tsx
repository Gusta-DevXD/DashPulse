import { useState } from 'react'
import { ApiError } from '../api/api'
import { baixarArquivoDaSolicitacao } from '../api/solicitacoes'
import { BOTAO_SECUNDARIO, ERRO, FOCO } from '../estilos'
import { tamanhoDeArquivo } from '../formato'
import { salvarArquivo } from '../salvarArquivo'

// O arquivo do atestado, com o botão de baixar. "id" é o da solicitação
export default function ArquivoSolicitacao({ id, nome, tamanho }: { id: number; nome: string; tamanho: number }) {
  const [baixando, setBaixando] = useState(false)
  const [erro, setErro] = useState('')

  // A API exige o token, então um link comum não serve: o conteúdo vem por ela
  async function baixar() {
    if (baixando) return
    setBaixando(true)
    setErro('')
    try {
      salvarArquivo(await baixarArquivoDaSolicitacao(id), nome)
    } catch (falha) {
      setErro(falha instanceof ApiError ? falha.message : 'Não foi possível baixar. Tente novamente.')
    }
    setBaixando(false)
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 text-sm break-all">
          {nome} · {tamanhoDeArquivo(tamanho)}
        </p>
        <button type="button" aria-disabled={baixando} onClick={baixar} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
          Baixar<span className="sr-only"> {nome}</span>
        </button>
      </div>
      <p role="alert" className={`${ERRO} empty:hidden`}>
        {erro}
      </p>
    </div>
  )
}
