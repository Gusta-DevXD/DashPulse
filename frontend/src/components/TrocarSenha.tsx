import { useState, type SubmitEvent } from 'react'
import { ApiError, trocarSenha } from '../api/api'
import { BOTAO, ERRO, FOCO } from '../estilos'
import { validarSenha, type ErrosSenha } from '../senhaForm'
import Aviso from './Aviso'
import CampoSenha from './CampoSenha'
import CartaoSeguranca from './CartaoSeguranca'

const VAZIO = { senhaAtual: '', novaSenha: '', confirmacao: '' }

export default function TrocarSenha() {
  const [campos, setCampos] = useState(VAZIO)
  const [erros, setErros] = useState<ErrosSenha>({})
  const [erroGeral, setErroGeral] = useState('')
  const [trocada, setTrocada] = useState(false)
  const [enviando, setEnviando] = useState(false)

  const mudar = (campo: keyof typeof VAZIO) => (valor: string) => setCampos((atual) => ({ ...atual, [campo]: valor }))

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return

    const novos = validarSenha(campos)
    setErros(novos)
    setErroGeral('')
    setTrocada(false)
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()

    setEnviando(true)
    try {
      await trocarSenha(campos.senhaAtual, campos.novaSenha)
      setCampos(VAZIO)
      setTrocada(true)
    } catch (falha) {
      setErroGeral(falha instanceof ApiError ? falha.message : 'Não foi possível trocar a senha. Tente novamente.')
    }
    setEnviando(false)
  }

  return (
    <CartaoSeguranca id="titulo-senha" titulo="Trocar senha" subtitulo="Os outros aparelhos precisarão entrar de novo, e os lembrados são esquecidos.">
      {trocada && <Aviso texto="Senha alterada." />}

      <form noValidate onSubmit={enviar} className="space-y-5">
        <CampoSenha
          id="senhaAtual"
          rotulo="Senha atual"
          autoComplete="current-password"
          valor={campos.senhaAtual}
          aoMudar={mudar('senhaAtual')}
          erro={erros.senhaAtual}
        />
        <CampoSenha
          id="novaSenha"
          rotulo="Nova senha"
          dica="Pelo menos 8 caracteres."
          autoComplete="new-password"
          valor={campos.novaSenha}
          aoMudar={mudar('novaSenha')}
          erro={erros.novaSenha}
        />
        <CampoSenha
          id="confirmacao"
          rotulo="Repita a nova senha"
          autoComplete="new-password"
          valor={campos.confirmacao}
          aoMudar={mudar('confirmacao')}
          erro={erros.confirmacao}
        />

        <p role="alert" className={`${ERRO} empty:hidden`}>
          {erroGeral}
        </p>

        <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
          {enviando ? 'Salvando…' : 'Trocar senha'}
        </button>
      </form>
    </CartaoSeguranca>
  )
}
