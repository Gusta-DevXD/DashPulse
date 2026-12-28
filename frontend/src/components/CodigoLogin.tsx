import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { ApiError, confirmarCodigo, reenviarCodigo, type EtapaCodigo, type Usuario } from '../api/api'
import { limparCodigo, validarCodigo } from '../codigoForm'
import { BOTAO, ERRO, FOCO } from '../estilos'
import Campo from './Campo'
import TelaPublica from './TelaPublica'

type Props = {
  email: string
  etapa: EtapaCodigo
  aoEntrar: (usuario: Usuario) => void
  // Volta para a senha. Com mensagem quando foi a API que encerrou este login
  aoVoltar: (mensagem?: string) => void
}

const NAO_ENVIADO = 'O e-mail com o código não saiu. Use "Reenviar código" para tentar de novo.'
const LINK = `min-h-11 cursor-pointer text-principal underline underline-offset-4 aria-disabled:cursor-wait aria-disabled:opacity-70 ${FOCO}`

// Segunda etapa do login: o código enviado por e-mail (RF45)
export default function CodigoLogin({ email, etapa, aoEntrar, aoVoltar }: Props) {
  const [codigo, setCodigo] = useState('')
  const [lembrar, setLembrar] = useState(false)
  const [erroCodigo, setErroCodigo] = useState<string>()
  const [erroGeral, setErroGeral] = useState(etapa.enviado ? '' : NAO_ENVIADO)
  const [reenviado, setReenviado] = useState(false)
  const [ocupado, setOcupado] = useState<'entrando' | 'reenviando'>()
  const campo = useRef<HTMLInputElement>(null)

  // A senha saiu da tela: o foco vai para o campo novo
  useEffect(() => campo.current?.focus(), [])

  function limparAvisos() {
    setErroCodigo(undefined)
    setErroGeral('')
    setReenviado(false)
  }

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (ocupado) return

    limparAvisos()
    const erro = validarCodigo(codigo)
    setErroCodigo(erro)
    if (erro) return campo.current?.focus()

    setOcupado('entrando')
    try {
      aoEntrar(await confirmarCodigo(etapa.desafio, codigo, lembrar))
    } catch (falha) {
      setOcupado(undefined)
      if (!(falha instanceof ApiError)) return setErroGeral('Não foi possível entrar. Tente novamente.')
      // 401: o código venceu ou já foi usado. 429: erros demais. Só resta recomeçar
      if (falha.status === 401 || falha.status === 429) return aoVoltar(falha.message)
      // Código errado: seleciona o que foi digitado, para corrigir por cima
      if (falha.status === 400) {
        setErroCodigo(falha.message)
        return campo.current?.select()
      }
      setErroGeral(falha.message)
    }
  }

  async function reenviar() {
    if (ocupado) return
    limparAvisos()
    setOcupado('reenviando')
    try {
      const { enviado } = await reenviarCodigo(etapa.desafio)
      // O código anterior deixou de valer
      setCodigo('')
      if (enviado) setReenviado(true)
      else setErroGeral(NAO_ENVIADO)
    } catch (falha) {
      if (falha instanceof ApiError && falha.status === 401) return aoVoltar(falha.message)
      // No limite de envios (429) a pessoa continua aqui: o último código ainda pode valer
      setErroGeral(falha instanceof ApiError ? falha.message : 'Não foi possível reenviar. Tente novamente.')
    }
    setOcupado(undefined)
  }

  return (
    <TelaPublica subtitulo="Confirme que é você com um código por e-mail.">
      <form noValidate onSubmit={enviar} className="mt-8 space-y-5">
        {/* O e-mail aparece inteiro: a pessoa acabou de digitá-lo, e assim percebe um erro */}
        <p id="destino" className="wrap-anywhere">
          Código para <strong>{email}</strong>. Vale por 10 minutos. Se não chegar, confira o spam.
        </p>

        <Campo id="codigo" rotulo="Código" dica="São 6 números." erro={erroCodigo} descricao="destino">
          {(a) => (
            <input
              {...a}
              ref={campo}
              // Teclado numérico e sugestão do código recebido, no celular
              inputMode="numeric"
              autoComplete="one-time-code"
              value={codigo}
              onChange={(e) => setCodigo(limparCodigo(e.target.value))}
              className={`${a.className} tracking-widest tabular-nums`}
            />
          )}
        </Campo>

        <div>
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={lembrar}
              onChange={(e) => setLembrar(e.target.checked)}
              aria-describedby="dica-lembrar"
              className={`size-5 shrink-0 ${FOCO}`}
            />
            Lembrar deste aparelho por 30 dias
          </label>
          <p id="dica-lembrar" className="text-sm text-suave">
            Não marque em computador compartilhado.
          </p>
        </div>

        {/* As duas regiões ficam sempre na página, para o leitor de tela anunciar a mudança */}
        <p role="alert" className={`${ERRO} empty:hidden`}>
          {erroGeral}
        </p>
        <p role="status" className="text-sm empty:hidden">
          {reenviado && 'Enviamos outro código. O anterior não vale mais.'}
        </p>

        <button type="submit" aria-disabled={!!ocupado} className={`${BOTAO} w-full ${FOCO}`}>
          {ocupado === 'entrando' ? 'Entrando…' : 'Entrar'}
        </button>

        <div className="flex flex-wrap justify-between gap-x-4">
          <button type="button" onClick={reenviar} aria-disabled={!!ocupado} className={LINK}>
            {ocupado === 'reenviando' ? 'Reenviando…' : 'Reenviar código'}
          </button>
          <button type="button" onClick={() => aoVoltar()} className={LINK}>
            Voltar
          </button>
        </div>
      </form>
    </TelaPublica>
  )
}
