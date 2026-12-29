import { Link } from 'react-router'
import { ApiError, type Perfil } from '../api/api'
import { listarMinhasSolicitacoes, listarSolicitacoes, type MinhaSolicitacao } from '../api/solicitacoes'
import { CARTAO, FOCO } from '../estilos'
import { podeAlterar } from '../paginas'
import { respostasNovas, textoAResponder } from '../solicitacaoForm'
import { useBusca } from '../useBusca'
import Falha from './Falha'

const LINK = `text-principal underline underline-offset-4 ${FOCO}`

// Usuário sem colaborador ligado (404) não tem pedidos: não é falha
const minhasOuNada = (): Promise<MinhaSolicitacao[]> =>
  listarMinhasSolicitacoes().catch((falha) => {
    if (falha instanceof ApiError && falha.status === 404) return []
    throw falha
  })

// No topo do Início (RF43): a resposta que a pessoa ainda não viu e, para ADMIN e RH, os pedidos a responder.
// Sem nada a dizer, nem aparece
export default function AvisosSolicitacoes({ perfil }: { perfil: Perfil }) {
  const minhas = useBusca(minhasOuNada, 'minhas', true, 'Não foi possível carregar as suas solicitações.')
  const abertas = useBusca(() => listarSolicitacoes('ABERTA'), 'abertas', podeAlterar(perfil), 'Não foi possível carregar as solicitações da equipe.')

  const respostas = respostasNovas(minhas.dados ?? [])
  const aResponder = textoAResponder(abertas.dados ?? [])
  if (!respostas.length && !aResponder && !minhas.erro && !abertas.erro) return null

  return (
    <section aria-labelledby="titulo-solicitacoes" className="space-y-3">
      <h2 id="titulo-solicitacoes" className="text-xl font-semibold">
        Solicitações
      </h2>
      {(respostas.length > 0 || aResponder) && (
        <ul className={`divide-y divide-linha ${CARTAO}`}>
          {aResponder && (
            <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <span className="font-medium">{aResponder}</span>
              <Link to="/solicitacoes?status=ABERTA" className={LINK}>
                Responder<span className="sr-only"> às solicitações</span>
              </Link>
            </li>
          )}
          {respostas.map(({ id, texto }) => (
            <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <span className="font-medium tabular-nums">{texto}</span>
              <Link to="/minhas-solicitacoes" className={LINK}>
                Ver<span className="sr-only"> a resposta da solicitação</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {minhas.erro && <Falha mensagem={minhas.erro} aoTentar={minhas.recarregar} />}
      {abertas.erro && <Falha mensagem={abertas.erro} aoTentar={abertas.recarregar} />}
    </section>
  )
}
