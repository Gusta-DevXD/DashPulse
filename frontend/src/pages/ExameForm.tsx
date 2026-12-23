import { useCallback, useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/api'
import { listarColaboradores } from '../api/colaboradores'
import { buscarExame, criarExame, editarExame, excluirExame, NOMES_TIPOS } from '../api/exames'
import Anexos from '../components/Anexos'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import { camposDe, EXAME_VAZIO, validarExame, type CamposExame, type ErrosExame } from '../exameForm'
import { hojeLocal } from '../formato'
import { BOTAO, BOTAO_PERIGO, BOTAO_SECUNDARIO, ERRO, FOCO } from '../estilos'

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')

type Opcao = { id: number; nome: string }

// Cria (/exames/novo) ou edita e exclui (/exames/:id)
export default function ExameForm() {
  const { id } = useParams()
  const navegar = useNavigate()
  // null: ainda carregando (o exame, na edição, e a lista de colaboradores)
  const [campos, setCampos] = useState<CamposExame | null>(null)
  const [colaboradores, setColaboradores] = useState<Opcao[]>([])
  const [falhaAoCarregar, setFalhaAoCarregar] = useState('')
  const [erros, setErros] = useState<ErrosExame>({})
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const botaoExcluir = useRef<HTMLButtonElement>(null)

  const carregar = useCallback(() => {
    // Só os ativos, até 100 (o limite de uma página da API)
    const ativos = listarColaboradores(new URLSearchParams({ ativo: 'true', porPagina: '100' }))
    Promise.all([ativos, id ? buscarExame(id) : null]).then(
      ([pagina, exame]) => {
        const opcoes = pagina.itens.map(({ id, nome }) => ({ id, nome }))
        // Na edição, um colaborador já desativado continua na lista, para não sumir do exame
        if (exame && !opcoes.some((o) => o.id === exame.colaboradorId)) {
          opcoes.push({ id: exame.colaboradorId, nome: `${exame.colaboradorNome} (desativado)` })
        }
        setColaboradores(opcoes)
        setCampos(exame ? camposDe(exame) : EXAME_VAZIO)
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
      navegar('/exames', { state: { aviso } })
    } catch (falha) {
      setErroGeral(mensagemDe(falha))
      setEnviando(false)
    }
  }

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { erros: novos, dados } = validarExame(campos!, hojeLocal())
    setErros(novos)
    setErroGeral('')

    // O foco vai para o primeiro campo com problema
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()

    concluir(() => (id ? editarExame(id, dados) : criarExame(dados)), id ? 'Exame atualizado.' : 'Exame criado.')
  }

  const mudar = (campo: keyof CamposExame) => (e: { target: { value: string } }) =>
    setCampos((atuais) => ({ ...atuais!, [campo]: e.target.value }))

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl font-semibold">{id ? 'Editar exame' : 'Novo exame'}</h1>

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
          <Campo id="tipo" rotulo="Tipo" erro={erros.tipo}>
            {(a) => (
              <select {...a} name="tipo" className={`${a.className} cursor-pointer`} value={campos.tipo} onChange={mudar('tipo')}>
                <option value="">Escolha</option>
                {Object.entries(NOMES_TIPOS).map(([valor, nome]) => (
                  <option key={valor} value={valor}>
                    {nome}
                  </option>
                ))}
              </select>
            )}
          </Campo>
          <Campo id="dataRealizacao" rotulo="Data de realização (opcional)" dica="Deixe em branco se o exame ainda não foi feito." erro={erros.dataRealizacao}>
            {(a) => <input {...a} type="date" name="dataRealizacao" value={campos.dataRealizacao} onChange={mudar('dataRealizacao')} />}
          </Campo>
          <Campo
            id="dataVencimento"
            rotulo="Vencimento (opcional)"
            dica="Quando precisa ser refeito. Em branco se não precisa, como no demissional."
            erro={erros.dataVencimento}
          >
            {(a) => <input {...a} type="date" name="dataVencimento" value={campos.dataVencimento} onChange={mudar('dataVencimento')} />}
          </Campo>
          <Campo id="observacao" rotulo="Observação (opcional)" dica="Sem resultado clínico: só a clínica ou o agendamento, por exemplo." erro={erros.observacao}>
            {(a) => (
              <textarea {...a} name="observacao" rows={3} className={`${a.className} min-h-24 py-2`} value={campos.observacao} onChange={mudar('observacao')} />
            )}
          </Campo>

          <p role="alert" className={`${ERRO} empty:hidden`}>
            {erroGeral}
          </p>

          <div className="flex flex-wrap gap-3">
            <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
              {enviando ? 'Salvando…' : 'Salvar'}
            </button>
            <Link to="/exames" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Cancelar
            </Link>
          </div>
        </form>
      )}

      {id && campos && <Anexos dono={{ exameId: id }} titulo="ASO" />}

      {/* Excluir pede confirmação na própria página */}
      {id && campos && (
        <div className="space-y-3 border-t border-linha pt-6">
          <button ref={botaoExcluir} type="button" aria-expanded={confirmando} onClick={() => setConfirmando(true)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            Excluir exame
          </button>
          {confirmando && (
            <div role="group" aria-labelledby="pergunta-excluir" className="space-y-3">
              <p id="pergunta-excluir">Excluir este exame? Os arquivos anexados também são apagados. Não dá para desfazer.</p>
              <div className="flex flex-wrap gap-3">
                <button type="button" aria-disabled={enviando} onClick={() => concluir(() => excluirExame(id), 'Exame excluído.')} className={`${BOTAO_PERIGO} ${FOCO}`}>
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
