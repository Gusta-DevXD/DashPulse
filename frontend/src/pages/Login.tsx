import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { ApiError, entrar, type EtapaCodigo, type Usuario } from '../api/api'
import Aviso from '../components/Aviso'
import CampoSenha from '../components/CampoSenha'
import CodigoLogin from '../components/CodigoLogin'
import TelaPublica from '../components/TelaPublica'
import { BOTAO, CAMPO, ERRO, FOCO } from '../estilos'

type Erros = { email?: string; senha?: string }

// Mesmas regras do backend, para avisar antes de gastar uma das tentativas de login
function validar(email: string, senha: string): Erros {
  const erros: Erros = {}
  if (!email.trim()) erros.email = 'Informe o e-mail.'
  else if (!/^\S+@\S+\.\S+$/.test(email.trim())) erros.email = 'Digite um e-mail válido, como nome@empresa.com.'
  if (!senha) erros.senha = 'Informe a senha.'
  else if (senha.length < 6) erros.senha = 'A senha tem no mínimo 6 caracteres.'
  return erros
}

export default function Login({ aoEntrar }: { aoEntrar: (usuario: Usuario) => void }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  // Preenchida quando a senha está certa e falta o código do e-mail
  const [etapa, setEtapa] = useState<EtapaCodigo>()
  // Quem volta da etapa do código, com o motivo se foi a API que a encerrou
  const [volta, setVolta] = useState<{ mensagem?: string | undefined }>()
  // Aviso deixado pela tela de criar a senha
  const avisoDaSenha: string | undefined = useLocation().state?.aviso
  const aviso = volta ? volta.mensagem : avisoDaSenha
  const [erros, setErros] = useState<Erros>({})
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const campoEmail = useRef<HTMLInputElement>(null)
  const campoSenha = useRef<HTMLInputElement>(null)

  // Ao voltar, falta digitar a senha. Se há um aviso, é ele que recebe o foco
  useEffect(() => {
    if (volta && !volta.mensagem) campoSenha.current?.focus()
  }, [volta])

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return

    const novos = validar(email, senha)
    setErros(novos)
    setErroGeral('')
    // O foco vai para o primeiro campo com problema, e o leitor de tela lê o erro dele
    if (novos.email) return campoEmail.current?.focus()
    if (novos.senha) return campoSenha.current?.focus()

    setEnviando(true)
    try {
      const resposta = await entrar(email.trim(), senha)
      if (!('etapa' in resposta)) return aoEntrar(resposta)
      // A senha já foi conferida: não precisa continuar na memória da tela
      setSenha('')
      setEtapa(resposta)
    } catch (erro) {
      // As mensagens de 401, 429 e servidor fora já vêm prontas no ApiError
      setErroGeral(erro instanceof ApiError ? erro.message : 'Não foi possível entrar. Tente novamente.')
    }
    setEnviando(false)
  }

  if (etapa) {
    return (
      <CodigoLogin
        email={email.trim()}
        etapa={etapa}
        aoEntrar={aoEntrar}
        aoVoltar={(mensagem) => {
          setEtapa(undefined)
          setVolta({ mensagem })
        }}
      />
    )
  }

  return (
    <TelaPublica subtitulo="Entre com seu e-mail e senha.">
      {aviso && (
        <div className="mt-6">
          <Aviso texto={aviso} />
        </div>
      )}

        {/* noValidate: os avisos são os nossos, não os balões do navegador */}
        <form noValidate onSubmit={enviar} className="mt-8 space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="email" className="block font-medium">
              E-mail
            </label>
            <input
              ref={campoEmail}
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={erros.email ? true : undefined}
              aria-describedby={erros.email ? 'erro-email' : undefined}
              className={`${CAMPO} ${FOCO}`}
            />
            {erros.email && (
              <p id="erro-email" className={ERRO}>
                {erros.email}
              </p>
            )}
          </div>

          <CampoSenha
            ref={campoSenha}
            id="senha"
            rotulo="Senha"
            autoComplete="current-password"
            valor={senha}
            aoMudar={setSenha}
            erro={erros.senha}
          />

          {/* Fica sempre na página: o leitor de tela só anuncia o que muda numa região que já existe */}
          <p role="alert" className={`${ERRO} empty:hidden`}>
            {erroGeral}
          </p>

          {/* aria-disabled em vez de disabled: o botão não perde o foco durante o envio */}
          <button
            type="submit"
            aria-disabled={enviando}
            className={`${BOTAO} w-full ${FOCO}`}
          >
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>

          <Link to="/esqueci-senha" className={`block text-center text-principal underline underline-offset-4 ${FOCO}`}>
            Esqueci a senha
          </Link>
        </form>
    </TelaPublica>
  )
}
