import { useRef, useState, type SubmitEvent } from 'react'
import { ApiError, entrar, type Usuario } from '../api/api'
import { BOTAO, ERRO, FOCO, FUNDO } from '../estilos'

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

// text-base (16px) evita o zoom automático no celular; h-11 dá 44px de alvo de toque.
// No tema escuro a sombra é esverdeada: uma sombra preta sumiria no fundo preto
const CAMPO =
  'h-11 w-full rounded-md border border-slate-500 bg-white px-3 text-base shadow-md aria-invalid:border-red-700 dark:bg-neutral-950 dark:shadow-green-500/20 dark:aria-invalid:border-red-400'

// Olho aberto: mostrar a senha. Olho riscado: ocultar
function IconeOlho({ riscado }: { riscado: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {riscado && <path d="M4 4l16 16" />}
    </svg>
  )
}

export default function Login({ aoEntrar }: { aoEntrar: (usuario: Usuario) => void }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [mostrarSenha, setMostrarSenha] = useState(false)
  const [erros, setErros] = useState<Erros>({})
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const campoEmail = useRef<HTMLInputElement>(null)
  const campoSenha = useRef<HTMLInputElement>(null)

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
      aoEntrar(await entrar(email.trim(), senha))
    } catch (erro) {
      // As mensagens de 401, 429 e servidor fora já vêm prontas no ApiError
      setErroGeral(erro instanceof ApiError ? erro.message : 'Não foi possível entrar. Tente novamente.')
      setEnviando(false)
    }
  }

  return (
    <main className={`${FUNDO} grid place-items-center p-6`}>
      <div className="w-full max-w-sm">
        <h1 className="text-3xl font-semibold">DashPulse</h1>
        <p className="mt-2 opacity-70">Entre com seu e-mail e senha.</p>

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

          <div className="space-y-1.5">
            <label htmlFor="senha" className="block font-medium">
              Senha
            </label>
            <div className="relative">
              <input
                ref={campoSenha}
                id="senha"
                type={mostrarSenha ? 'text' : 'password'}
                autoComplete="current-password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                aria-invalid={erros.senha ? true : undefined}
                aria-describedby={erros.senha ? 'erro-senha' : undefined}
                className={`${CAMPO} ${FOCO} pr-12`}
              />
              {/* Só ícone na tela: o nome do botão para o leitor de tela vem do aria-label */}
              <button
                type="button"
                onClick={() => setMostrarSenha(!mostrarSenha)}
                aria-controls="senha"
                aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                title={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                className={`absolute top-0 right-0 grid size-11 cursor-pointer place-items-center rounded-md ${FOCO}`}
              >
                <IconeOlho riscado={mostrarSenha} />
              </button>
            </div>
            {erros.senha && (
              <p id="erro-senha" className={ERRO}>
                {erros.senha}
              </p>
            )}
          </div>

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
        </form>
      </div>
    </main>
  )
}
