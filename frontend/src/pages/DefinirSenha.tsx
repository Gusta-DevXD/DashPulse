import { useState, type SubmitEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ApiError, definirSenha, sair } from '../api/api'
import CampoSenha from '../components/CampoSenha'
import TelaPublica from '../components/TelaPublica'
import { BOTAO, ERRO, FOCO } from '../estilos'
import { validarSenha, type ErrosSenha } from '../senhaForm'

// Aberta pelo link do convite ou da redefinição: /definir-senha#token=...
export default function DefinirSenha({ logado }: { logado: boolean }) {
  const token = new URLSearchParams(useLocation().hash.slice(1)).get('token')
  const navegar = useNavigate()
  const [novaSenha, setNovaSenha] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erros, setErros] = useState<ErrosSenha>({})
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return

    const novos = validarSenha({ novaSenha, confirmacao })
    setErros(novos)
    setErroGeral('')
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()

    setEnviando(true)
    try {
      await definirSenha(token!, novaSenha)
      // Uma sessão aberta neste navegador não pode impedir o login com a senha nova
      if (logado) await sair().catch(() => {})
      navegar('/login', { replace: true, state: { aviso: 'Senha criada. Entre com o seu e-mail e a nova senha.' } })
    } catch (falha) {
      setErroGeral(falha instanceof ApiError ? falha.message : 'Não foi possível salvar. Tente novamente.')
      setEnviando(false)
    }
  }

  return (
    <TelaPublica subtitulo="Crie a sua senha.">
      <div className="mt-8 space-y-5">
        {!token ? (
          <p role="alert" className={ERRO}>
            Link incompleto. Abra o endereço inteiro que chegou no e-mail.
          </p>
        ) : (
          <form noValidate onSubmit={enviar} className="space-y-5">
            <CampoSenha
              id="novaSenha"
              rotulo="Nova senha"
              dica="Pelo menos 8 caracteres."
              autoComplete="new-password"
              valor={novaSenha}
              aoMudar={setNovaSenha}
              erro={erros.novaSenha}
            />
            <CampoSenha
              id="confirmacao"
              rotulo="Repita a nova senha"
              autoComplete="new-password"
              valor={confirmacao}
              aoMudar={setConfirmacao}
              erro={erros.confirmacao}
            />
            <p role="alert" className={`${ERRO} empty:hidden`}>
              {erroGeral}
            </p>
            <button type="submit" aria-disabled={enviando} className={`${BOTAO} w-full ${FOCO}`}>
              {enviando ? 'Salvando…' : 'Salvar senha'}
            </button>
          </form>
        )}
        {/* Para quem está logado a tela de pedir o link não existe */}
        {!logado && (
          <Link to="/esqueci-senha" className={`block text-center text-principal underline underline-offset-4 ${FOCO}`}>
            Pedir um novo link
          </Link>
        )}
      </div>
    </TelaPublica>
  )
}
