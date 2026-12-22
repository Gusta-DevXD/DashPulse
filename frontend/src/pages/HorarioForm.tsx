import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/api'
import { buscarHorario, criarHorario, editarHorario, excluirHorario } from '../api/horas'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import { BOTAO, BOTAO_PERIGO, BOTAO_SECUNDARIO, ERRO, FOCO } from '../estilos'
import { camposDoHorario, DIAS_DO_HORARIO, HORARIO_VAZIO, NOMES_DOS_DIAS, validarHorario, type CamposHorario, type Erros } from '../horasForm'

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')

// Cria (/horarios/novo) ou edita e exclui (/horarios/:id)
export default function HorarioForm() {
  const { id } = useParams()
  const navegar = useNavigate()
  const [campos, setCampos] = useState<CamposHorario | null>(id ? null : HORARIO_VAZIO)
  const [falhaAoCarregar, setFalhaAoCarregar] = useState('')
  const [tentativa, setTentativa] = useState(0)
  const [erros, setErros] = useState<Erros<CamposHorario>>({})
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const botaoExcluir = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!id) return
    buscarHorario(id).then(
      (h) => setCampos(camposDoHorario(h)),
      (falha) => setFalhaAoCarregar(mensagemDe(falha)),
    )
  }, [id, tentativa])

  async function concluir(acao: () => Promise<unknown>, aviso: string) {
    if (enviando) return
    setEnviando(true)
    setErroGeral('')
    try {
      await acao()
      navegar('/horarios', { state: { aviso } })
    } catch (falha) {
      // Nome repetido e horário em uso vêm com a mensagem da API
      setErroGeral(mensagemDe(falha))
      setEnviando(false)
    }
  }

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { erros: novos, dados } = validarHorario(campos!)
    setErros(novos)
    setErroGeral('')
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()
    concluir(() => (id ? editarHorario(id, dados) : criarHorario(dados)), id ? 'Horário atualizado.' : 'Horário criado.')
  }

  const mudar = (campo: keyof CamposHorario) => (e: { target: { value: string } }) =>
    setCampos((atuais) => ({ ...atuais!, [campo]: e.target.value }))

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl font-semibold">{id ? 'Editar horário' : 'Novo horário'}</h1>

      {falhaAoCarregar ? (
        <Falha mensagem={falhaAoCarregar} aoTentar={() => (setFalhaAoCarregar(''), setTentativa((n) => n + 1))} />
      ) : !campos ? (
        <p role="status">Carregando…</p>
      ) : (
        <form noValidate onSubmit={enviar} className="space-y-5">
          <Campo id="nome" rotulo="Nome" erro={erros.nome}>
            {(a) => <input {...a} type="text" name="nome" maxLength={100} value={campos.nome} onChange={mudar('nome')} />}
          </Campo>

          <fieldset className="space-y-4">
            <legend className="font-medium">Jornada de cada dia</legend>
            {/* Ligada a cada campo (descricao), para o leitor de tela ler junto com o dia */}
            <p id="instrucao-jornada" className="text-sm text-suave">
              Em horas e minutos: 08:30 ou 0830. Deixe em branco o dia de folga.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {DIAS_DO_HORARIO.map((dia) => (
                <Campo key={dia} id={dia} rotulo={NOMES_DOS_DIAS[dia]} descricao="instrucao-jornada" erro={erros[dia]}>
                  {(a) => <input {...a} type="text" inputMode="numeric" name={dia} placeholder="08:30" value={campos[dia]} onChange={mudar(dia)} />}
                </Campo>
              ))}
            </div>
          </fieldset>

          <p className="text-sm text-suave">
            Mudar a jornada recalcula também os meses passados dos colaboradores que usam este horário.
          </p>

          <p role="alert" className={`${ERRO} empty:hidden`}>
            {erroGeral}
          </p>

          <div className="flex flex-wrap gap-3">
            <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
              {enviando ? 'Salvando…' : 'Salvar'}
            </button>
            <Link to="/horarios" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Cancelar
            </Link>
          </div>
        </form>
      )}

      {id && campos && (
        <div className="space-y-3 border-t border-linha pt-6">
          <button ref={botaoExcluir} type="button" aria-expanded={confirmando} onClick={() => setConfirmando(true)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            Excluir horário
          </button>
          {confirmando && (
            <div role="group" aria-labelledby="pergunta-excluir" className="space-y-3">
              <p id="pergunta-excluir">Excluir este horário? Não dá para desfazer. Se houver colaboradores com ele, a exclusão é recusada.</p>
              <div className="flex flex-wrap gap-3">
                <button type="button" aria-disabled={enviando} onClick={() => concluir(() => excluirHorario(id), 'Horário excluído.')} className={`${BOTAO_PERIGO} ${FOCO}`}>
                  Sim, excluir
                </button>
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
