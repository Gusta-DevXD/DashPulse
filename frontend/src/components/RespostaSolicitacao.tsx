import { useRef, useState, type SubmitEvent } from 'react'
import { ApiError } from '../api/api'
import { NOMES_LANCAMENTO, responderSolicitacao, type Lancamento, type Resposta, type SolicitacaoDaEquipe } from '../api/solicitacoes'
import { BOTAO, BOTAO_PERIGO, BOTAO_SECUNDARIO, ERRO, FOCO } from '../estilos'
import { erroDoMotivo, textoDoPeriodo } from '../solicitacaoForm'
import Campo from './Campo'

type Props = { solicitacao: SolicitacaoDaEquipe; aoResponder: (aviso: string) => void }

// Aprovar ou recusar um pedido de férias ou um atestado aberto. As duas respostas são definitivas, por isso pedem confirmação
export default function RespostaSolicitacao({ solicitacao: s, aoResponder }: Props) {
  const [aberta, setAberta] = useState<'APROVAR' | 'RECUSAR'>() // qual resposta está sendo confirmada
  // Só no atestado: a API sugere e o RH pode trocar
  const [lancamento, setLancamento] = useState<Lancamento>(s.sugestao ?? 'FALTAS')
  const [motivo, setMotivo] = useState('')
  const [erroMotivo, setErroMotivo] = useState<string>()
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const atestado = s.tipo === 'ATESTADO'
  const nome = `${atestado ? 'Atestado' : 'Pedido'} de ${s.colaboradorNome}`
  const botaoAprovar = useRef<HTMLButtonElement>(null)
  const botaoRecusar = useRef<HTMLButtonElement>(null)

  async function responder(resposta: Resposta, aviso: string) {
    if (enviando) return
    setEnviando(true)
    setErro('')
    try {
      await responderSolicitacao(s.id, resposta)
      aoResponder(aviso) // a lista recarrega e este bloco sai da tela
    } catch (falha) {
      // Datas ocupadas depois do pedido, já respondido por outra pessoa...: vem com a mensagem da API
      setErro(falha instanceof ApiError ? falha.message : 'Não foi possível responder. Tente novamente.')
      setEnviando(false)
    }
  }

  function recusar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const problema = erroDoMotivo(motivo)
    setErroMotivo(problema)
    if (problema) return (evento.currentTarget.elements.namedItem('motivo') as HTMLElement).focus()
    responder({ aprovada: false, motivo: motivo.trim() }, `${nome} recusado.`)
  }

  const aprovar = () =>
    atestado
      ? responder({ aprovada: true, lancamento }, `${nome} aprovado e lançado como ${NOMES_LANCAMENTO[lancamento].toLowerCase()}.`)
      : responder({ aprovada: true }, `${nome} aprovado. As férias foram lançadas.`)

  function abrir(qual: 'APROVAR' | 'RECUSAR') {
    setErro('')
    setAberta(qual)
  }

  // Desistir devolve o foco ao botão que abriu a pergunta
  function fechar() {
    ;(aberta === 'APROVAR' ? botaoAprovar : botaoRecusar).current?.focus()
    setAberta(undefined)
  }

  const voltar = (
    <button type="button" autoFocus={aberta === 'APROVAR'} onClick={fechar} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
      Voltar
    </button>
  )

  return (
    <div className="space-y-3">
      {atestado && (
        <fieldset>
          <legend className="font-medium">
            Lançar como<span className="sr-only"> o atestado de {s.colaboradorNome}</span>
          </legend>
          <div className="flex flex-wrap gap-x-6">
            {(Object.keys(NOMES_LANCAMENTO) as Lancamento[]).map((opcao) => (
              <label key={opcao} className="flex min-h-11 cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name={`lancamento-${s.id}`}
                  className={`size-5 ${FOCO}`}
                  checked={lancamento === opcao}
                  onChange={() => setLancamento(opcao)}
                />
                {NOMES_LANCAMENTO[opcao]}
                {opcao === s.sugestao && ' (sugerido)'}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {/* O nome completa o botão para o leitor de tela: há um par por pedido */}
      <div className="flex flex-wrap gap-3">
        <button ref={botaoAprovar} type="button" aria-expanded={aberta === 'APROVAR'} aria-disabled={enviando} onClick={() => abrir('APROVAR')} className={`${BOTAO} ${FOCO}`}>
          Aprovar<span className="sr-only"> {atestado ? 'o atestado' : 'o pedido'} de {s.colaboradorNome}</span>
        </button>
        <button ref={botaoRecusar} type="button" aria-expanded={aberta === 'RECUSAR'} aria-disabled={enviando} onClick={() => abrir('RECUSAR')} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
          Recusar<span className="sr-only"> {atestado ? 'o atestado' : 'o pedido'} de {s.colaboradorNome}</span>
        </button>
      </div>

      {aberta === 'APROVAR' && (
        <div role="group" aria-labelledby={`pergunta-${s.id}`} className="space-y-3">
          <p id={`pergunta-${s.id}`}>
            {atestado
              ? `Aprovar o atestado de ${textoDoPeriodo(s)} e lançar como ${NOMES_LANCAMENTO[lancamento].toLowerCase()}?`
              : `Aprovar e lançar as férias de ${textoDoPeriodo(s)}?`}
            {atestado && lancamento === 'FALTAS' && ' Feriados e folgas do horário não viram falta.'}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              aria-disabled={enviando}
              onClick={aprovar}
              className={`${BOTAO} ${FOCO}`}
            >
              {enviando ? 'Enviando…' : 'Sim, aprovar'}
            </button>
            {voltar}
          </div>
        </div>
      )}

      {aberta === 'RECUSAR' && (
        <form noValidate onSubmit={recusar} className="max-w-xl space-y-3">
          <Campo id={`motivo-${s.id}`} rotulo="Motivo da recusa" dica={atestado ? 'Quem enviou vai ler. Não escreva dados de saúde.' : 'Quem pediu vai ler.'} erro={erroMotivo}>
            {(a) => <textarea {...a} autoFocus name="motivo" rows={3} className={`${a.className} min-h-24 py-2`} value={motivo} onChange={(e) => setMotivo(e.target.value)} />}
          </Campo>
          <div className="flex flex-wrap gap-3">
            <button type="submit" aria-disabled={enviando} className={`${BOTAO_PERIGO} ${FOCO}`}>
              {enviando ? 'Enviando…' : atestado ? 'Recusar atestado' : 'Recusar pedido'}
            </button>
            {voltar}
          </div>
        </form>
      )}

      {erro && (
        <p role="alert" className={ERRO}>
          {erro}
        </p>
      )}
    </div>
  )
}
