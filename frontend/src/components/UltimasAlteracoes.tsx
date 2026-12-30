import { Link } from 'react-router'
import { textoDa } from '../alteracoes'
import { listarAlteracoes, type Alteracao } from '../api/alteracoes'
import { CARTAO, FOCO } from '../estilos'
import { dataHora } from '../formato'
import { useBusca } from '../useBusca'
import Falha from './Falha'

// O que mudou em cima; quando e quem embaixo, para caber em tela estreita
function Linha({ alteracao }: { alteracao: Alteracao }) {
  const { antes, nome, depois } = textoDa(alteracao)
  return (
    <li className="px-4 py-3 wrap-anywhere">
      <p>
        {antes}
        {nome && alteracao.colaboradorId !== null ? (
          <Link to={`/colaboradores/${alteracao.colaboradorId}`} className={`text-principal underline underline-offset-4 ${FOCO}`}>
            {nome}
          </Link>
        ) : (
          nome
        )}
        {depois}
      </p>
      <p className="text-sm text-suave tabular-nums">
        {dataHora(alteracao.quando)} · {alteracao.autor}
      </p>
    </li>
  )
}

// Últimas alterações do sistema (RF11). Só para ADMIN e RH: a API recusa os outros perfis
export default function UltimasAlteracoes() {
  const { dados, erro, recarregar } = useBusca(listarAlteracoes, 'alteracoes', true, 'Não foi possível carregar as últimas alterações.')

  return (
    <section aria-labelledby="titulo-alteracoes" className="space-y-3">
      <h2 id="titulo-alteracoes" className="text-xl font-semibold">
        Últimas alterações
      </h2>
      {erro ? (
        <Falha mensagem={erro} aoTentar={recarregar} />
      ) : !dados ? (
        <p role="status">Carregando…</p>
      ) : dados.length === 0 ? (
        <p>Nenhuma alteração registrada.</p>
      ) : (
        <ul className={`divide-y divide-linha ${CARTAO}`}>
          {dados.map((alteracao, i) => (
            <Linha key={i} alteracao={alteracao} />
          ))}
        </ul>
      )}
    </section>
  )
}
