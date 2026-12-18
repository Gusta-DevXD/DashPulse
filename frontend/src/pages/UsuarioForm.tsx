import { useCallback, useEffect, useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/api'
import type { Colaborador } from '../api/colaboradores'
import {
  alterarStatusUsuario,
  buscarUsuario,
  criarUsuario,
  editarUsuario,
  enviarLink,
  listarTodosColaboradores,
  type UsuarioDoSistema,
} from '../api/usuarios'
import Acessos from '../components/Acessos'
import Aviso from '../components/Aviso'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import { BOTAO, BOTAO_SECUNDARIO, ERRO, ETIQUETA, FOCO } from '../estilos'
import { NOMES_PERFIS } from '../paginas'
import { camposDoUsuario, situacaoDe, USUARIO_VAZIO, validarUsuario, type CamposUsuario, type ErrosUsuario } from '../usuarioForm'

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')

// usuario null: cadastro novo
type Carregado = { colaboradores: Colaborador[]; campos: CamposUsuario; usuario: UsuarioDoSistema | null }

// Cria (/usuarios/novo) ou edita (/usuarios/:id). euId: quem está logado
export default function UsuarioForm({ euId }: { euId: number }) {
  const { id } = useParams()
  const navegar = useNavigate()
  const [carregado, setCarregado] = useState<Carregado | null>(null)
  const [falhaAoCarregar, setFalhaAoCarregar] = useState('')
  const [erros, setErros] = useState<ErrosUsuario>({})
  const [erroGeral, setErroGeral] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)

  const carregar = useCallback(() => {
    Promise.all([listarTodosColaboradores(), id ? buscarUsuario(id) : null]).then(
      ([colaboradores, usuario]) =>
        setCarregado({ colaboradores, usuario, campos: usuario ? camposDoUsuario(usuario) : USUARIO_VAZIO }),
      (falha) => setFalhaAoCarregar(mensagemDe(falha)),
    )
  }, [id])

  useEffect(carregar, [carregar])

  // Uma ação por vez. E-mail repetido e outras recusas vêm com a mensagem da API
  async function fazer(acao: () => Promise<void>) {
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
    const { erros: novos, dados } = validarUsuario(carregado!.campos)
    setErros(novos)
    setErroGeral('')
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()

    fazer(async () => {
      let mensagem: string
      if (id) {
        const salvo = await editarUsuario(id, dados)
        const trocouEmail = salvo.email !== carregado!.usuario!.email
        mensagem =
          trocouEmail && salvo.convitePendente
            ? 'Usuário atualizado. O convite do e-mail antigo deixou de valer: abra o usuário e envie de novo.'
            : 'Usuário atualizado.'
      } else {
        const { conviteEnviado } = await criarUsuario(dados)
        mensagem = conviteEnviado
          ? 'Usuário criado. O convite foi enviado por e-mail.'
          : 'Usuário criado, mas o e-mail do convite falhou. Abra o usuário e envie de novo.'
      }
      navegar('/usuarios', { state: { aviso: mensagem } })
    })
  }

  // Ficam na tela, para não perder o que foi digitado e ainda não salvo
  function mudarStatus(ativo: boolean) {
    fazer(async () => {
      const usuario = await alterarStatusUsuario(id!, ativo)
      setCarregado((atual) => ({ ...atual!, usuario }))
      setAviso(ativo ? 'Usuário reativado.' : 'Usuário desativado.')
    })
  }

  function mandarLink() {
    fazer(async () => {
      await enviarLink(id!)
      setAviso('E-mail enviado. O link anterior deixou de valer.')
    })
  }

  const mudar = (campo: keyof CamposUsuario) => (e: { target: { value: string } }) =>
    setCarregado((atual) => ({ ...atual!, campos: { ...atual!.campos, [campo]: e.target.value } }))

  const titulo = <h1 className="text-3xl font-semibold">{id ? 'Editar usuário' : 'Novo usuário'}</h1>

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

  const { colaboradores, campos, usuario } = carregado
  const souEu = usuario?.id === euId
  const situacao = usuario && situacaoDe(usuario)
  const ligar = (campo: keyof CamposUsuario) => ({ name: campo, value: campos[campo], onChange: mudar(campo) })

  return (
    <div className="space-y-6">
      {titulo}

      <form noValidate onSubmit={enviar} className="max-w-xl space-y-5">
        <Campo
          id="email"
          rotulo="E-mail"
          erro={erros.email}
          {...(souEu ? { dica: 'Se mudar o seu e-mail, você precisará entrar de novo.' } : {})}
        >
          {(a) => <input {...a} {...ligar('email')} type="email" autoComplete="off" />}
        </Campo>
        <Campo id="perfil" rotulo="Perfil" erro={erros.perfil} {...(souEu ? { dica: 'Você não pode mudar o seu próprio perfil.' } : {})}>
          {(a) => (
            <select {...a} {...ligar('perfil')} disabled={souEu}>
              <option value="">Escolha o perfil</option>
              {Object.entries(NOMES_PERFIS).map(([perfil, nome]) => (
                <option key={perfil} value={perfil}>
                  {nome}
                </option>
              ))}
            </select>
          )}
        </Campo>
        <Campo id="colaboradorId" rotulo="Colaborador (opcional)" dica="Liga o acesso ao cadastro da pessoa.">
          {(a) => (
            <select {...a} {...ligar('colaboradorId')}>
              <option value="">Nenhum</option>
              {colaboradores.map((pessoa) => (
                <option key={pessoa.id} value={pessoa.id}>
                  {pessoa.nome}
                  {pessoa.ativo ? '' : ' (inativo)'}
                </option>
              ))}
            </select>
          )}
        </Campo>

        {!id && <p className="text-suave">A pessoa recebe um e-mail para criar a própria senha. O link vale por 48 horas.</p>}

        <p role="alert" className={`${ERRO} empty:hidden`}>
          {erroGeral}
        </p>

        <div className="flex flex-wrap gap-3">
          <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
            {enviando ? 'Salvando…' : 'Salvar'}
          </button>
          <Link to="/usuarios" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            Cancelar
          </Link>
        </div>
      </form>

      {/* Usuário não é excluído: só desativado */}
      {usuario && (
        <div className="space-y-3 border-t border-linha pt-6">
          {aviso && <Aviso texto={aviso} />}
          <p>
            Situação:{' '}
            <span className={`${ETIQUETA} ${usuario.ativo ? 'bg-ok-fraco text-ok' : 'bg-linha text-suave'}`}>{situacao}</span>
          </p>
          <div className="flex flex-wrap gap-3">
            {usuario.ativo && (
              <button type="button" aria-disabled={enviando} onClick={mandarLink} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
                {usuario.convitePendente ? 'Reenviar convite' : 'Enviar link de nova senha'}
              </button>
            )}
            {!souEu && (
              <button
                type="button"
                aria-disabled={enviando}
                onClick={() => mudarStatus(!usuario.ativo)}
                className={`${BOTAO_SECUNDARIO} ${FOCO}`}
              >
                {usuario.ativo ? 'Desativar usuário' : 'Reativar usuário'}
              </button>
            )}
          </div>
        </div>
      )}

      {id && <Acessos id={id} />}
    </div>
  )
}
