import { useCallback, useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, type Usuario } from '../api/api'
import { buscarEvento, criarEvento, editarEvento, excluirEvento, listarConvidaveis, type Pessoa } from '../api/eventos'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import { camposDe, EVENTO_VAZIO, filtrarPessoas, podeMexer, validarEvento, type CamposEvento, type ErrosEvento } from '../eventoForm'
import { BOTAO, BOTAO_PERIGO, BOTAO_SECUNDARIO, CAMPO, CARTAO, ERRO, FOCO } from '../estilos'
import { mesDe } from '../tempo'

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')

// Cria (/eventos/nova) ou edita e exclui (/eventos/:id)
export default function EventoForm({ usuario }: { usuario: Usuario }) {
  const { id } = useParams()
  const navegar = useNavigate()
  // null: ainda carregando (a reunião, na edição, e a lista de quem pode ser convidado)
  const [campos, setCampos] = useState<CamposEvento | null>(null)
  const [pessoas, setPessoas] = useState<Pessoa[]>([])
  const [busca, setBusca] = useState('')
  const [semPermissao, setSemPermissao] = useState(false)
  const [falhaAoCarregar, setFalhaAoCarregar] = useState('')
  const [erros, setErros] = useState<ErrosEvento>({})
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  // O mês da reunião, para a lista abrir nele depois de excluir
  const [mesOriginal, setMesOriginal] = useState('')
  const botaoExcluir = useRef<HTMLButtonElement>(null)

  const carregar = useCallback(() => {
    Promise.all([listarConvidaveis(), id ? buscarEvento(id) : null]).then(
      ([convidaveis, evento]) => {
        // GESTOR numa reunião de outro: a API recusaria a gravação; avisa antes
        if (evento && !podeMexer(evento, usuario)) return setSemPermissao(true)
        // Convidado que foi desativado continua marcado e visível, para a pessoa desmarcar
        const faltam = (evento?.participantes ?? []).filter((p) => !convidaveis.some((c) => c.id === p.id))
        setPessoas([...convidaveis, ...faltam.map((p) => ({ id: p.id, nome: `${p.nome} (desativado)` }))])
        if (evento) setMesOriginal(mesDe(evento.data))
        setCampos(evento ? camposDe(evento) : EVENTO_VAZIO)
      },
      (falha) => setFalhaAoCarregar(mensagemDe(falha)),
    )
  }, [id, usuario])

  useEffect(carregar, [carregar])

  // Grava ou exclui e volta para a lista no mês da reunião, que mostra o aviso
  async function concluir(acao: () => Promise<unknown>, aviso: string, mes: string) {
    if (enviando) return
    setEnviando(true)
    setErroGeral('')
    try {
      await acao()
      navegar(`/eventos?mes=${mes}`, { state: { aviso } })
    } catch (falha) {
      // Convidado inativo, reunião de outro e outras recusas vêm com a mensagem da API
      setErroGeral(mensagemDe(falha))
      setEnviando(false)
    }
  }

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { erros: novos, dados } = validarEvento(campos!)
    setErros(novos)
    setErroGeral('')

    // O foco vai para o primeiro campo com problema (nos convidados, a primeira caixa)
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return evento.currentTarget.querySelector<HTMLElement>(`[name="${primeiro}"]`)?.focus()

    concluir(() => (id ? editarEvento(id, dados) : criarEvento(dados)), id ? 'Reunião atualizada.' : 'Reunião criada.', mesDe(dados.data))
  }

  const mudar = (campo: Exclude<keyof CamposEvento, 'participantes'>) => (e: { target: { value: string } }) =>
    setCampos((atuais) => ({ ...atuais!, [campo]: e.target.value }))

  // Marca ou desmarca um convidado
  const alternar = (pessoaId: number) =>
    setCampos((atuais) => ({
      ...atuais!,
      participantes: atuais!.participantes.includes(pessoaId)
        ? atuais!.participantes.filter((p) => p !== pessoaId)
        : [...atuais!.participantes, pessoaId],
    }))

  // Quem está marcado continua marcado mesmo que a busca o esconda; o contador mostra o total
  const visiveis = filtrarPessoas(pessoas, busca)

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl font-semibold">{id ? 'Editar reunião' : 'Nova reunião'}</h1>

      {falhaAoCarregar ? (
        <Falha
          mensagem={falhaAoCarregar}
          aoTentar={() => {
            setFalhaAoCarregar('')
            carregar()
          }}
        />
      ) : semPermissao ? (
        <div className="space-y-4">
          <p>Só quem marcou a reunião, o ADMIN ou o RH podem alterá-la.</p>
          <Link to="/eventos" className={`${BOTAO_SECUNDARIO} inline-flex items-center ${FOCO}`}>
            Voltar às reuniões
          </Link>
        </div>
      ) : !campos ? (
        <p role="status">Carregando…</p>
      ) : (
        <form noValidate onSubmit={enviar} className="space-y-5">
          <Campo id="titulo" rotulo="Título" erro={erros.titulo}>
            {(a) => <input {...a} name="titulo" maxLength={120} value={campos.titulo} onChange={mudar('titulo')} />}
          </Campo>
          <Campo id="data" rotulo="Data" erro={erros.data}>
            {(a) => <input {...a} type="date" name="data" value={campos.data} onChange={mudar('data')} />}
          </Campo>
          {/* Início e fim lado a lado em tela larga; um embaixo do outro no celular */}
          <div className="grid gap-5 sm:grid-cols-2">
            <Campo id="horaInicio" rotulo="Início" erro={erros.horaInicio}>
              {(a) => <input {...a} type="time" name="horaInicio" value={campos.horaInicio} onChange={mudar('horaInicio')} />}
            </Campo>
            <Campo id="horaFim" rotulo="Fim" erro={erros.horaFim}>
              {(a) => <input {...a} type="time" name="horaFim" value={campos.horaFim} onChange={mudar('horaFim')} />}
            </Campo>
          </div>
          <Campo id="local" rotulo="Local (opcional)" dica="Sala, endereço ou link da chamada." erro={erros.local}>
            {(a) => <input {...a} name="local" maxLength={120} value={campos.local} onChange={mudar('local')} />}
          </Campo>
          <Campo id="descricao" rotulo="Descrição (opcional)" erro={erros.descricao}>
            {(a) => (
              <textarea {...a} name="descricao" rows={3} maxLength={1000} className={`${a.className} min-h-24 py-2`} value={campos.descricao} onChange={mudar('descricao')} />
            )}
          </Campo>

          <fieldset aria-describedby={erros.participantes ? 'erro-participantes' : undefined} className="space-y-3">
            <legend className="font-medium">Convidados</legend>
            <input
              id="busca-convidados"
              type="search"
              aria-label="Buscar convidado pelo nome"
              placeholder="Buscar pelo nome"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className={`${CAMPO} ${FOCO}`}
            />
            {/* O leitor de tela avisa quantos estão marcados a cada mudança */}
            <p aria-live="polite" className="text-sm text-suave">
              {campos.participantes.length === 1 ? '1 convidado' : `${campos.participantes.length} convidados`}
            </p>
            <ul className={`max-h-72 space-y-1 overflow-y-auto p-2 ${CARTAO}`}>
              {visiveis.length === 0 && <li className="px-2 py-2 text-suave">Ninguém com esse nome.</li>}
              {visiveis.map((p) => (
                <li key={p.id}>
                  {/* A linha inteira é clicável e tem 44 px de altura, bom para o dedo */}
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-texto/5">
                    <input
                      type="checkbox"
                      name="participantes"
                      checked={campos.participantes.includes(p.id)}
                      onChange={() => alternar(p.id)}
                      className={`size-5 shrink-0 cursor-pointer accent-principal ${FOCO}`}
                    />
                    <span className="wrap-anywhere">{p.nome}</span>
                  </label>
                </li>
              ))}
            </ul>
            {erros.participantes && (
              <p id="erro-participantes" className={ERRO}>
                {erros.participantes}
              </p>
            )}
          </fieldset>

          <p role="alert" className={`${ERRO} empty:hidden`}>
            {erroGeral}
          </p>

          <div className="flex flex-wrap gap-3">
            <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
              {enviando ? 'Salvando…' : 'Salvar'}
            </button>
            <Link to={mesOriginal ? `/eventos?mes=${mesOriginal}` : '/eventos'} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Cancelar
            </Link>
          </div>
        </form>
      )}

      {/* Excluir pede confirmação na própria página */}
      {id && campos && (
        <div className="space-y-3 border-t border-linha pt-6">
          <button ref={botaoExcluir} type="button" aria-expanded={confirmando} onClick={() => setConfirmando(true)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            Excluir reunião
          </button>
          {confirmando && (
            <div role="group" aria-labelledby="pergunta-excluir" className="space-y-3">
              <p id="pergunta-excluir">Excluir esta reunião? Os convites também saem. Não dá para desfazer.</p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  aria-disabled={enviando}
                  onClick={() => concluir(() => excluirEvento(id), 'Reunião excluída.', mesOriginal)}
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
