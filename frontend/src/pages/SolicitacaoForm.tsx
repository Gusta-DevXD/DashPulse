import { useState, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '../api/api'
import { pedirFerias } from '../api/solicitacoes'
import Campo from '../components/Campo'
import { BOTAO, BOTAO_SECUNDARIO, ERRO, FOCO } from '../estilos'
import { hojeLocal } from '../formato'
import { diasDoPedido, PEDIDO_VAZIO, textoDeDias, validarPedido, type CamposPedido, type ErrosPedido } from '../solicitacaoForm'

// Pede férias para a própria pessoa (/minhas-solicitacoes/nova)
export default function SolicitacaoForm() {
  const navegar = useNavigate()
  const [campos, setCampos] = useState(PEDIDO_VAZIO)
  const [erros, setErros] = useState<ErrosPedido>({})
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const dias = diasDoPedido(campos)

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    const { erros: novos, dados } = validarPedido(campos, hojeLocal())
    setErros(novos)
    setErroGeral('')

    // O foco vai para o primeiro campo com problema
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()

    setEnviando(true)
    try {
      await pedirFerias(dados)
      navegar('/minhas-solicitacoes', { state: { aviso: 'Pedido enviado. A resposta do RH vai aparecer aqui e no Início.' } })
    } catch (falha) {
      // Datas ocupadas, poucos dias e outras recusas vêm com a mensagem da API
      setErroGeral(falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')
      setEnviando(false)
    }
  }

  const mudar = (campo: keyof CamposPedido) => (e: { target: { value: string } }) =>
    setCampos((atuais) => ({ ...atuais, [campo]: e.target.value }))

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">Pedir férias</h1>
        <p className="mt-1 text-suave">
          O RH recebe o pedido e responde. Seu saldo está em{' '}
          <Link to="/meus-dados" className={`text-principal underline underline-offset-4 ${FOCO}`}>
            Meus dados
          </Link>
          .
        </p>
      </div>

      <form noValidate onSubmit={enviar} className="space-y-5">
        <Campo id="inicio" rotulo="Início" dica="O primeiro dia fora do trabalho." erro={erros.inicio}>
          {(a) => <input {...a} type="date" name="inicio" value={campos.inicio} onChange={mudar('inicio')} />}
        </Campo>
        <Campo id="fim" rotulo="Fim" dica="O último dia fora do trabalho." erro={erros.fim}>
          {(a) => <input {...a} type="date" name="fim" value={campos.fim} onChange={mudar('fim')} />}
        </Campo>
        {/* Sempre na tela, para o leitor de tela anunciar quando o total muda */}
        <p role="status" className="empty:hidden">
          {dias && `Total: ${textoDeDias(dias)}, contando o primeiro e o último.`}
        </p>
        <Campo id="observacao" rotulo="Observação (opcional)" dica="Só você, o RH e a administração leem. Não escreva dados de saúde." erro={erros.observacao}>
          {(a) => (
            <textarea {...a} name="observacao" rows={3} className={`${a.className} min-h-24 py-2`} value={campos.observacao} onChange={mudar('observacao')} />
          )}
        </Campo>

        <p role="alert" className={`${ERRO} empty:hidden`}>
          {erroGeral}
        </p>

        <div className="flex flex-wrap gap-3">
          <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
            {enviando ? 'Enviando…' : 'Enviar pedido'}
          </button>
          <Link to="/minhas-solicitacoes" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            Voltar
          </Link>
        </div>
      </form>
    </div>
  )
}
