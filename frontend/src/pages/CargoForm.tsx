import { useCallback, useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/api'
import { buscarCargo, criarCargo, editarCargo, excluirCargo } from '../api/cargos'
import { camposDe, CARGO_VAZIO, validarCargo, type CamposCargo, type ErrosCargo } from '../cargoForm'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import HistoricoCargo from '../components/HistoricoCargo'
import { BOTAO, BOTAO_PERIGO, BOTAO_SECUNDARIO, ERRO, FOCO } from '../estilos'

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')

// Cria (/cargos/novo) ou edita e exclui (/cargos/:id)
export default function CargoForm() {
  const { id } = useParams()
  const navegar = useNavigate()
  // null: ainda carregando o cargo que será editado
  const [campos, setCampos] = useState<CamposCargo | null>(id ? null : CARGO_VAZIO)
  const [nomeSalvo, setNomeSalvo] = useState('')
  const [falhaAoCarregar, setFalhaAoCarregar] = useState('')
  const [erros, setErros] = useState<ErrosCargo>({})
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const botaoExcluir = useRef<HTMLButtonElement>(null)

  const carregar = useCallback(() => {
    if (!id) return
    buscarCargo(id).then(
      (cargo) => {
        setCampos(camposDe(cargo))
        setNomeSalvo(cargo.nome)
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
      navegar('/cargos', { state: { aviso } })
    } catch (falha) {
      // Nome repetido, cargo em uso e outras recusas vêm com a mensagem da API
      setErroGeral(mensagemDe(falha))
      setEnviando(false)
    }
  }

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { erros: novos, dados } = validarCargo(campos!)
    setErros(novos)
    setErroGeral('')

    // O foco vai para o primeiro campo com problema
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()

    concluir(() => (id ? editarCargo(id, dados) : criarCargo(dados)), id ? 'Cargo atualizado.' : 'Cargo criado.')
  }

  const mudar = (campo: keyof CamposCargo) => (e: { target: { value: string } }) =>
    setCampos((atuais) => ({ ...atuais!, [campo]: e.target.value }))

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl font-semibold">{id ? 'Editar cargo' : 'Novo cargo'}</h1>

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
          <Campo id="nome" rotulo="Nome" erro={erros.nome}>
            {(a) => <input {...a} name="nome" value={campos.nome} onChange={mudar('nome')} />}
          </Campo>
          <Campo id="descricao" rotulo="Descrição (opcional)" erro={erros.descricao}>
            {(a) => (
              <textarea {...a} name="descricao" rows={3} className={`${a.className} min-h-24 py-2`} value={campos.descricao} onChange={mudar('descricao')} />
            )}
          </Campo>
          <Campo id="salario" rotulo="Salário de referência" dica="Em reais, como 3.500,00." erro={erros.salario}>
            {(a) => <input {...a} name="salario" inputMode="decimal" value={campos.salario} onChange={mudar('salario')} />}
          </Campo>
          <Campo id="carga" rotulo="Carga horária semanal" dica="Em horas, de 1 a 44." erro={erros.carga}>
            {(a) => <input {...a} name="carga" inputMode="numeric" value={campos.carga} onChange={mudar('carga')} />}
          </Campo>

          <p role="alert" className={`${ERRO} empty:hidden`}>
            {erroGeral}
          </p>

          <div className="flex flex-wrap gap-3">
            <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
              {enviando ? 'Salvando…' : 'Salvar'}
            </button>
            <Link to="/cargos" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Cancelar
            </Link>
          </div>
        </form>
      )}

      {/* Quem chega aqui é ADMIN ou RH, os mesmos da rota */}
      {id && campos && <HistoricoCargo id={id} />}

      {/* Excluir pede confirmação na própria página */}
      {id && campos && (
        <div className="space-y-3 border-t border-linha pt-6">
          <button ref={botaoExcluir} type="button" aria-expanded={confirmando} onClick={() => setConfirmando(true)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            Excluir cargo
          </button>
          {confirmando && (
            <div role="group" aria-labelledby="pergunta-excluir" className="space-y-3">
              <p id="pergunta-excluir" className="wrap-anywhere">
                Excluir o cargo “{nomeSalvo}”? Não dá para desfazer.
              </p>
              <div className="flex flex-wrap gap-3">
                <button type="button" aria-disabled={enviando} onClick={() => concluir(() => excluirCargo(id), 'Cargo excluído.')} className={`${BOTAO_PERIGO} ${FOCO}`}>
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
