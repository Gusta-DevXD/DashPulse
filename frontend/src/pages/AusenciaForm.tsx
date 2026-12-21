import { useCallback, useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/api'
import { buscarAusencia, criarAusencia, editarAusencia, excluirAusencia, NOMES_TIPOS } from '../api/ausencias'
import { listarColaboradores } from '../api/colaboradores'
import { AUSENCIA_VAZIA, camposDe, validarAusencia, type CamposAusencia, type ErrosAusencia } from '../ausenciaForm'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import { BOTAO, BOTAO_PERIGO, BOTAO_SECUNDARIO, ERRO, FOCO } from '../estilos'

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')

type Opcao = { id: number; nome: string }

// Cria (/ausencias/nova) ou edita e exclui (/ausencias/:id)
export default function AusenciaForm() {
  const { id } = useParams()
  const navegar = useNavigate()
  // null: ainda carregando (a ausência, na edição, e a lista de colaboradores)
  const [campos, setCampos] = useState<CamposAusencia | null>(null)
  const [colaboradores, setColaboradores] = useState<Opcao[]>([])
  const [falhaAoCarregar, setFalhaAoCarregar] = useState('')
  const [erros, setErros] = useState<ErrosAusencia>({})
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const botaoExcluir = useRef<HTMLButtonElement>(null)

  const carregar = useCallback(() => {
    // Só os ativos, até 100 (o limite de uma página da API)
    const ativos = listarColaboradores(new URLSearchParams({ ativo: 'true', porPagina: '100' }))
    Promise.all([ativos, id ? buscarAusencia(id) : null]).then(
      ([pagina, ausencia]) => {
        const opcoes = pagina.itens.map(({ id, nome }) => ({ id, nome }))
        // Na edição, um colaborador já desativado continua na lista, para não sumir da ausência
        if (ausencia && !opcoes.some((o) => o.id === ausencia.colaboradorId)) {
          opcoes.push({ id: ausencia.colaboradorId, nome: `${ausencia.colaboradorNome} (desativado)` })
        }
        setColaboradores(opcoes)
        setCampos(ausencia ? camposDe(ausencia) : AUSENCIA_VAZIA)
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
      navegar('/ausencias', { state: { aviso } })
    } catch (falha) {
      // Sobreposição, data antes da admissão e outras recusas vêm com a mensagem da API
      setErroGeral(mensagemDe(falha))
      setEnviando(false)
    }
  }

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { erros: novos, dados } = validarAusencia(campos!)
    setErros(novos)
    setErroGeral('')

    // O foco vai para o primeiro campo com problema
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()

    concluir(() => (id ? editarAusencia(id, dados) : criarAusencia(dados)), id ? 'Ausência atualizada.' : 'Ausência criada.')
  }

  const mudar = (campo: keyof CamposAusencia) => (e: { target: { value: string } }) =>
    setCampos((atuais) => ({ ...atuais!, [campo]: e.target.value }))

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl font-semibold">{id ? 'Editar ausência' : 'Nova ausência'}</h1>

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
          <Campo id="inicio" rotulo="Início" erro={erros.inicio}>
            {(a) => <input {...a} type="date" name="inicio" value={campos.inicio} onChange={mudar('inicio')} />}
          </Campo>
          <Campo id="fim" rotulo="Fim" dica="O último dia fora do trabalho." erro={erros.fim}>
            {(a) => <input {...a} type="date" name="fim" value={campos.fim} onChange={mudar('fim')} />}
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
            <Link to="/ausencias" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Cancelar
            </Link>
          </div>
        </form>
      )}

      {/* Excluir pede confirmação na própria página */}
      {id && campos && (
        <div className="space-y-3 border-t border-linha pt-6">
          <button ref={botaoExcluir} type="button" aria-expanded={confirmando} onClick={() => setConfirmando(true)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            Excluir ausência
          </button>
          {confirmando && (
            <div role="group" aria-labelledby="pergunta-excluir" className="space-y-3">
              <p id="pergunta-excluir">Excluir esta ausência? Não dá para desfazer.</p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  aria-disabled={enviando}
                  onClick={() => concluir(() => excluirAusencia(id), 'Ausência excluída.')}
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
