import { useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'
import { ApiError, esqueciSenha } from '../api/api'
import Aviso from '../components/Aviso'
import Campo from '../components/Campo'
import TelaPublica from '../components/TelaPublica'
import { BOTAO, ERRO, FOCO } from '../estilos'

export default function EsqueciSenha() {
  const [email, setEmail] = useState('')
  const [erro, setErro] = useState('')
  const [erroGeral, setErroGeral] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [enviando, setEnviando] = useState(false)

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    setErroGeral('')

    const invalido = !/^\S+@\S+\.\S+$/.test(email.trim())
    setErro(invalido ? 'Digite um e-mail válido, como nome@empresa.com.' : '')
    if (invalido) return (evento.currentTarget.elements.namedItem('email') as HTMLElement).focus()

    setEnviando(true)
    try {
      await esqueciSenha(email.trim())
      setEnviado(true)
    } catch (falha) {
      setErroGeral(falha instanceof ApiError ? falha.message : 'Não foi possível enviar. Tente novamente.')
    }
    setEnviando(false)
  }

  return (
    <TelaPublica subtitulo="Receba por e-mail um link para criar uma nova senha.">
      <div className="mt-8 space-y-5">
        {enviado ? (
          <Aviso texto="Se houver uma conta com esse e-mail, o link chega em instantes. Ele vale por 1 hora." />
        ) : (
          <form noValidate onSubmit={enviar} className="space-y-5">
            <Campo id="email" rotulo="E-mail" erro={erro}>
              {(a) => (
                <input {...a} name="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
              )}
            </Campo>
            <p role="alert" className={`${ERRO} empty:hidden`}>
              {erroGeral}
            </p>
            <button type="submit" aria-disabled={enviando} className={`${BOTAO} w-full ${FOCO}`}>
              {enviando ? 'Enviando…' : 'Enviar link'}
            </button>
          </form>
        )}
        <Link to="/login" className={`block text-center text-principal underline underline-offset-4 ${FOCO}`}>
          Voltar para o login
        </Link>
      </div>
    </TelaPublica>
  )
}
