import { useCallback, useEffect, useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/api'
import { listarCargos, type Cargo } from '../api/cargos'
import { alterarStatus, buscarColaborador, criarColaborador, editarColaborador } from '../api/colaboradores'
import { camposDe, COLABORADOR_VAZIO, validarColaborador, type CamposColaborador, type ErrosColaborador } from '../colaboradorForm'
import Anexos from '../components/Anexos'
import Aviso from '../components/Aviso'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import ValesColaborador from '../components/ValesColaborador'
import { BOTAO, BOTAO_SECUNDARIO, ERRO, ETIQUETA, FOCO } from '../estilos'

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')

// O que precisa chegar da API antes de mostrar o formulário
type Carregado = { cargos: Cargo[]; campos: CamposColaborador; ativo: boolean }

// Cria (/colaboradores/novo) ou edita, desativa e reativa (/colaboradores/:id)
export default function ColaboradorForm() {
  const { id } = useParams()
  const navegar = useNavigate()
  // null: ainda carregando
  const [carregado, setCarregado] = useState<Carregado | null>(null)
  const [falhaAoCarregar, setFalhaAoCarregar] = useState('')
  const [erros, setErros] = useState<ErrosColaborador>({})
  const [erroGeral, setErroGeral] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)

  const carregar = useCallback(() => {
    Promise.all([listarCargos(), id ? buscarColaborador(id) : null]).then(
      ([cargos, pessoa]) =>
        setCarregado({ cargos, campos: pessoa ? camposDe(pessoa) : COLABORADOR_VAZIO, ativo: pessoa?.ativo ?? true }),
      (falha) => setFalhaAoCarregar(mensagemDe(falha)),
    )
  }, [id])

  useEffect(carregar, [carregar])

  // Faz uma gravação por vez. CPF repetido e outras recusas vêm com a mensagem da API
  async function gravar(acao: () => Promise<void>) {
    if (enviando) return
    setEnviando(true)
    setErroGeral('')
    setAviso('')
    try {
      await acao()
    } catch (falha) {
      setErroGeral(mensagemDe(falha))
    }
    setEnviando(false)
  }

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { erros: novos, dados } = validarColaborador(carregado!.campos)
    setErros(novos)
    setErroGeral('')

    // O foco vai para o primeiro campo com problema
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()

    gravar(async () => {
      await (id ? editarColaborador(id, dados) : criarColaborador(dados))
      navegar('/colaboradores', { state: { aviso: id ? 'Colaborador atualizado.' : 'Colaborador criado.' } })
    })
  }

  // Fica na tela, para não perder o que foi digitado e ainda não salvo
  function mudarStatus(ativo: boolean) {
    gravar(async () => {
      await alterarStatus(id!, ativo)
      setCarregado((atual) => ({ ...atual!, ativo }))
      setAviso(
        ativo
          ? 'Colaborador reativado. Se a pessoa tinha login, um administrador precisa ativá-lo em Usuários.'
          : 'Colaborador desativado. Se a pessoa tinha login, ele foi bloqueado.',
      )
    })
  }

  const mudar = (campo: keyof CamposColaborador) => (e: { target: { value: string } }) =>
    setCarregado((atual) => ({ ...atual!, campos: { ...atual!.campos, [campo]: e.target.value } }))

  const titulo = <h1 className="text-3xl font-semibold">{id ? 'Editar colaborador' : 'Novo colaborador'}</h1>

  if (falhaAoCarregar || !carregado) {
    return (
      <>
        {titulo}
        {falhaAoCarregar ? (
          <Falha
            mensagem={falhaAoCarregar}
            aoTentar={() => {
              setFalhaAoCarregar('')
              carregar()
            }}
          />
        ) : (
          <p role="status">Carregando…</p>
        )}
      </>
    )
  }

  const { cargos, campos, ativo } = carregado
  const estagio = campos.tipoContrato === 'ESTAGIO'
  // Atributos comuns dos campos de texto e data
  const ligar = (campo: keyof CamposColaborador) => ({ name: campo, value: campos[campo], onChange: mudar(campo) })

  return (
    <div className="max-w-xl space-y-6">
      {titulo}

      {cargos.length === 0 && (
        <p>
          Cadastre um{' '}
          <Link to="/cargos/novo" className={`text-principal underline underline-offset-4 ${FOCO}`}>
            cargo
          </Link>{' '}
          antes do primeiro colaborador.
        </p>
      )}

      <form noValidate onSubmit={enviar} className="space-y-5">
        <Campo id="nome" rotulo="Nome" erro={erros.nome}>
          {(a) => <input {...a} {...ligar('nome')} />}
        </Campo>
        <Campo id="cpf" rotulo="CPF" erro={erros.cpf}>
          {(a) => <input {...a} {...ligar('cpf')} inputMode="numeric" />}
        </Campo>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo id="email" rotulo="E-mail (opcional)" erro={erros.email}>
            {(a) => <input {...a} {...ligar('email')} type="email" />}
          </Campo>
          <Campo id="telefone" rotulo="Telefone (opcional)" erro={erros.telefone}>
            {(a) => <input {...a} {...ligar('telefone')} type="tel" />}
          </Campo>
        </div>
        <Campo id="cargoId" rotulo="Cargo" erro={erros.cargoId}>
          {(a) => (
            <select {...a} {...ligar('cargoId')}>
              <option value="">Escolha o cargo</option>
              {cargos.map((cargo) => (
                <option key={cargo.id} value={cargo.id}>
                  {cargo.nome} ({cargo.cargaHorariaSemanal} h)
                </option>
              ))}
            </select>
          )}
        </Campo>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo id="tipoContrato" rotulo="Contrato" dica={estagio ? 'Cargo de até 30 horas semanais.' : undefined}>
            {(a) => (
              <select {...a} {...ligar('tipoContrato')}>
                <option value="CLT">CLT</option>
                <option value="ESTAGIO">Estágio</option>
              </select>
            )}
          </Campo>
          <Campo id="salario" rotulo={estagio ? 'Bolsa' : 'Salário'} dica="Em reais, como 3.500,00." erro={erros.salario}>
            {(a) => <input {...a} {...ligar('salario')} inputMode="decimal" />}
          </Campo>
          <Campo id="dataAdmissao" rotulo="Admissão" erro={erros.dataAdmissao}>
            {(a) => <input {...a} {...ligar('dataAdmissao')} type="date" />}
          </Campo>
          <Campo id="dataFim" rotulo={estagio ? 'Término' : 'Término (opcional)'} erro={erros.dataFim}>
            {(a) => <input {...a} {...ligar('dataFim')} type="date" />}
          </Campo>
        </div>

        <p role="alert" className={`${ERRO} empty:hidden`}>
          {erroGeral}
        </p>

        <div className="flex flex-wrap gap-3">
          <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
            {enviando ? 'Salvando…' : 'Salvar'}
          </button>
          <Link to="/colaboradores" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            Cancelar
          </Link>
        </div>
      </form>

      {/* Colaborador não é excluído: só desativado, e dá para voltar atrás */}
      {id && (
        <div className="space-y-3 border-t border-linha pt-6">
          {aviso && <Aviso texto={aviso} />}
          <p>
            Situação:{' '}
            <span className={`${ETIQUETA} ${ativo ? 'bg-ok-fraco text-ok' : 'bg-linha text-suave'}`}>
              {ativo ? 'Ativo' : 'Inativo'}
            </span>
          </p>
          <button type="button" aria-disabled={enviando} onClick={() => mudarStatus(!ativo)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            {ativo ? 'Desativar colaborador' : 'Reativar colaborador'}
          </button>
          {ativo && <p className="text-sm text-suave">Desativar também bloqueia o login da pessoa, se ela tiver um.</p>}
        </div>
      )}

      {/* Quem abre este cadastro (ADMIN e RH) também cuida dos vales */}
      {id && <ValesColaborador colaboradorId={id} />}

      {/* Contrato e documentos (RF14) */}
      {id && <Anexos dono={{ colaboradorId: id }} titulo="Documentos" escolherTipo />}
    </div>
  )
}
