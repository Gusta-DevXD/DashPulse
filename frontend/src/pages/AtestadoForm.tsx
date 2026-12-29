import { useState, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { EXTENSOES, formatoDe } from '../anexoForm'
import { ApiError } from '../api/api'
import { enviarAtestado } from '../api/solicitacoes'
import { prepararArquivo, validarAtestado, type CamposAtestado, type ErrosAtestado } from '../atestadoForm'
import Campo from '../components/Campo'
import { BOTAO, BOTAO_SECUNDARIO, ERRO, FOCO } from '../estilos'
import { hojeLocal } from '../formato'
import { diasDoPedido, textoDeDias } from '../solicitacaoForm'

// Envia o atestado da própria pessoa (/minhas-solicitacoes/atestado)
export default function AtestadoForm() {
  const navegar = useNavigate()
  const [campos, setCampos] = useState<CamposAtestado>({ inicio: '', fim: '' })
  const [erros, setErros] = useState<ErrosAtestado>({})
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const dias = diasDoPedido(campos)

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    const campoArquivo = evento.currentTarget.elements.namedItem('arquivo') as HTMLInputElement
    const arquivo = campoArquivo.files?.[0]
    const novos = validarAtestado(campos, arquivo, hojeLocal())
    setErros(novos)
    setErroGeral('')

    // O foco vai para o primeiro campo com problema
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()

    setEnviando(true)
    try {
      const pronto = await prepararArquivo(arquivo!)
      if (!pronto) {
        setErros({ arquivo: 'Não foi possível reduzir a foto, e ela passa de 3 MB. Tire outra ou envie um PDF.' })
        setEnviando(false)
        return campoArquivo.focus()
      }
      await enviarAtestado(campos, pronto, formatoDe(pronto.name)!)
      navegar('/minhas-solicitacoes', { state: { aviso: 'Atestado enviado. A resposta do RH vai aparecer aqui e no Início.' } })
    } catch (falha) {
      // Outro atestado nas datas, limite de envios e outras recusas vêm com a mensagem da API
      setErroGeral(falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')
      setEnviando(false)
    }
  }

  const mudar = (campo: keyof CamposAtestado) => (e: { target: { value: string } }) =>
    setCampos((atuais) => ({ ...atuais, [campo]: e.target.value }))

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">Enviar atestado</h1>
        <p className="mt-1 text-suave">Só para dias inteiros. Para algumas horas, como uma consulta, fale com o RH.</p>
      </div>

      <form noValidate onSubmit={enviar} className="space-y-5">
        <Campo id="inicio" rotulo="Primeiro dia" erro={erros.inicio}>
          {(a) => <input {...a} type="date" name="inicio" value={campos.inicio} onChange={mudar('inicio')} />}
        </Campo>
        <Campo id="fim" rotulo="Último dia" dica="Se for um dia só, repita a data." erro={erros.fim}>
          {(a) => <input {...a} type="date" name="fim" value={campos.fim} onChange={mudar('fim')} />}
        </Campo>
        {/* Sempre na tela, para o leitor de tela anunciar quando o total muda */}
        <p role="status" className="empty:hidden">
          {dias && `Total: ${textoDeDias(dias)}, contando o primeiro e o último.`}
        </p>
        <Campo
          id="arquivo"
          rotulo="Arquivo"
          dica="Foto (JPEG ou PNG) ou PDF de até 3 MB. Só o RH, a administração e você veem o arquivo."
          erro={erros.arquivo}
        >
          {(a) => <input {...a} type="file" name="arquivo" accept={EXTENSOES} className={`${a.className} cursor-pointer py-2`} />}
        </Campo>

        <p role="alert" className={`${ERRO} empty:hidden`}>
          {erroGeral}
        </p>

        <div className="flex flex-wrap gap-3">
          <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
            {enviando ? 'Enviando…' : 'Enviar atestado'}
          </button>
          <Link to="/minhas-solicitacoes" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            Voltar
          </Link>
        </div>
      </form>
    </div>
  )
}
