import { useCallback, useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/api'
import { buscarFalta, criarFalta, editarFalta, excluirFalta } from '../api/faltas'
import { listarColaboradores } from '../api/colaboradores'
import { FALTA_VAZIA, camposDe, validarFalta, type CamposFalta, type ErrosFalta } from '../faltaForm'
import Anexos from '../components/Anexos'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import { hojeLocal } from '../formato'
import { BOTAO, BOTAO_PERIGO, BOTAO_SECUNDARIO, ERRO, FOCO } from '../estilos'

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')

type Opcao = { id: number; nome: string }

// Cria (/faltas/nova) ou edita e exclui (/faltas/:id)
export default function FaltaForm() {
  const { id } = useParams()
  const navegar = useNavigate()
  // null: ainda carregando (a falta, na edição, e a lista de colaboradores)
  const [campos, setCampos] = useState<CamposFalta | null>(null)
  const [colaboradores, setColaboradores] = useState<Opcao[]>([])
  const [falhaAoCarregar, setFalhaAoCarregar] = useState('')
  const [erros, setErros] = useState<ErrosFalta>({})
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const botaoExcluir = useRef<HTMLButtonElement>(null)

  const carregar = useCallback(() => {
    // Só os ativos, até 100 (o limite de uma página da API)
    const ativos = listarColaboradores(new URLSearchParams({ ativo: 'true', porPagina: '100' }))
    Promise.all([ativos, id ? buscarFalta(id) : null]).then(
      ([pagina, falta]) => {
        const opcoes = pagina.itens.map(({ id, nome }) => ({ id, nome }))
        // Na edição, um colaborador já desativado continua na lista, para não sumir da falta
        if (falta && !opcoes.some((o) => o.id === falta.colaboradorId)) {
          opcoes.push({ id: falta.colaboradorId, nome: `${falta.colaboradorNome} (desativado)` })
        }
        setColaboradores(opcoes)
        setCampos(falta ? camposDe(falta) : FALTA_VAZIA)
      },
      (falha) => setFalhaAoCarregar(mensagemDe(falha)),
    )
  }, [id])

  useEffect(carregar, [carregar])

  // Grava ou exclui e volta para a lista, que mostra o aviso
  async function concluir(acao: () => Promise<unknown>, aviso: string) {
    if (enviando) return
    setEnviando(true)
    setErroGeral('')
    try {
      await acao()
      navegar('/faltas', { state: { aviso } })
    } catch (falha) {
      // Falta repetida, dia de férias, data antes da admissão e outras recusas vêm com a mensagem da API
      setErroGeral(mensagemDe(falha))
      setEnviando(false)
    }
  }

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { erros: novos, dados } = validarFalta(campos!, hojeLocal())
    setErros(novos)
    setErroGeral('')

    // O foco vai para o primeiro campo com problema
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()

    concluir(() => (id ? editarFalta(id, dados) : criarFalta(dados)), id ? 'Falta atualizada.' : 'Falta criada.')
  }

  const mudar = (campo: keyof CamposFalta) => (e: { target: { value: string } }) =>
    setCampos((atuais) => ({ ...atuais!, [campo]: e.target.value }))

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl font-semibold">{id ? 'Editar falta' : 'Nova falta'}</h1>

      {falhaAoCarregar ? (
        <Falha
          mensagem={falhaAoCarregar}
          aoTentar={() => {
            setFalhaAoCarregar('')
            carregar()
          }}
        />
      ) : !campos ? (
        <p role="status">Carregando…</p>
      ) : (
        <form noValidate onSubmit={enviar} className="space-y-5">
          <Campo id="colaboradorId" rotulo="Colaborador" erro={erros.colaboradorId}>
            {(a) => (
              <select {...a} name="colaboradorId" className={`${a.className} cursor-pointer`} value={campos.colaboradorId} onChange={mudar('colaboradorId')}>
                <option value="">Escolha</option>
                {colaboradores.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            )}
          </Campo>
          <Campo id="data" rotulo="Data" dica="Um dia só. Para vários dias, lance uma falta por dia." erro={erros.data}>
            {(a) => <input {...a} type="date" name="data" max={hojeLocal()} value={campos.data} onChange={mudar('data')} />}
          </Campo>
          <Campo id="justificada" rotulo="Situação" dica="Com atestado ou abono, a falta não reduz as férias." erro={erros.justificada}>
            {(a) => (
              <select {...a} name="justificada" className={`${a.className} cursor-pointer`} value={campos.justificada} onChange={mudar('justificada')}>
                <option value="">Escolha</option>
                <option value="false">Injustificada</option>
                <option value="true">Justificada (atestado ou abono)</option>
              </select>
            )}
          </Campo>
          <Campo id="motivo" rotulo="Motivo (opcional)" dica="Não registre diagnóstico nem CID." erro={erros.motivo}>
            {(a) => (
              <textarea {...a} name="motivo" rows={3} className={`${a.className} min-h-24 py-2`} value={campos.motivo} onChange={mudar('motivo')} />
            )}
          </Campo>

          <p role="alert" className={`${ERRO} empty:hidden`}>
            {erroGeral}
          </p>

          <div className="flex flex-wrap gap-3">
            <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
              {enviando ? 'Salvando…' : 'Salvar'}
            </button>
            <Link to="/faltas" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Cancelar
            </Link>
          </div>
        </form>
      )}

      {/* Comprovante da falta (RF28) */}
      {id && campos && <Anexos dono={{ faltaId: id }} titulo="Comprovante" />}

      {/* Excluir pede confirmação na própria página */}
      {id && campos && (
        <div className="space-y-3 border-t border-linha pt-6">
          <button ref={botaoExcluir} type="button" aria-expanded={confirmando} onClick={() => setConfirmando(true)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            Excluir falta
          </button>
          {confirmando && (
            <div role="group" aria-labelledby="pergunta-excluir" className="space-y-3">
              <p id="pergunta-excluir">Excluir esta falta? Os arquivos anexados também são apagados. Não dá para desfazer.</p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  aria-disabled={enviando}
                  onClick={() => concluir(() => excluirFalta(id), 'Falta excluída.')}
                  className={`${BOTAO_PERIGO} ${FOCO}`}
                >
                  Sim, excluir
                </button>
                {/* O foco começa na opção que não apaga nada */}
                <button
                  type="button"
                  autoFocus
                  onClick={() => {
                    setConfirmando(false)
                    botaoExcluir.current?.focus()
                  }}
                  className={`${BOTAO_SECUNDARIO} ${FOCO}`}
                >
                  Não excluir
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
