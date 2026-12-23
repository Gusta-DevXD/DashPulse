import { Link } from 'react-router'
import { ApiError, type Perfil } from '../api/api'
import { listarCalendario, NOMES_ITENS, type ItemCalendario } from '../api/calendario'
import { listarColaboradores } from '../api/colaboradores'
import { buscarMeuBanco } from '../api/horas'
import { listarMinhasPendencias } from '../api/meu'
import { listarPendencias, type Pendencia } from '../api/pendencias'
import { CARTAO, ERRO, ETIQUETA, FOCO } from '../estilos'
import { manterFoco } from '../foco'
import { data, hojeLocal, quandoVence } from '../formato'
import { podeAlterar } from '../paginas'
import { avisoDoBanco, cartoesDe, foraEm, juntarMeses, mesesDe, PRAZO, proximosDias, resumoPendencias, type Cartao, type TipoCartao } from '../painel'
import { diaDaSemana, saldoHhmm } from '../tempo'
import { useBusca } from '../useBusca'
import Falha from './Falha'

const LINK = `text-principal underline underline-offset-4 ${FOCO}`

// O que o cartão mostra. Vazio: ainda carregando
type Conteudo = { texto?: string; aviso?: string; erro?: string; aoTentar?: () => void }

const numero = (n: number | undefined, erro?: string, aoTentar?: () => void): Conteudo =>
  erro ? { erro, aoTentar } : n === undefined ? {} : { texto: String(n) }

// Sem colaborador ligado ou sem controle iniciado não é falha: o cartão explica
const meuBanco = (): Promise<Conteudo> =>
  buscarMeuBanco().then(
    (banco) => ({ texto: saldoHhmm(banco.saldo) }),
    (falha) => {
      const aviso = falha instanceof ApiError ? avisoDoBanco(falha.status) : undefined
      if (!aviso) throw falha
      return { aviso }
    },
  )

// O mesmo para as próprias pendências: sem colaborador ligado, o bloco explica
const minhasPendencias = (): Promise<{ lista?: Pendencia[]; aviso?: string }> =>
  listarMinhasPendencias(PRAZO).then(
    (lista) => ({ lista }),
    (falha) => {
      const aviso = falha instanceof ApiError ? avisoDoBanco(falha.status) : undefined
      if (!aviso) throw falha
      return { aviso }
    },
  )

function CartaoResumo({ cartao, conteudo }: { cartao: Cartao; conteudo: Conteudo }) {
  const { texto, aviso, erro, aoTentar } = conteudo
  // Vencidas fica vermelha só acima de zero; o nome do cartão já diz o que é
  const cor = cartao.tipo === 'VENCIDAS' && texto !== '0' ? 'text-erro' : ''
  const corpo = (
    <>
      <p className="text-sm text-suave">{cartao.nome}</p>
      {erro ? (
        // Só avisa o leitor de tela quando a falha é do próprio cartão; as outras a lista já anuncia
        <p role={aoTentar && 'alert'} className={`mt-1 ${ERRO}`}>
          {erro}
        </p>
      ) : aviso ? (
        <p className="mt-1 text-sm">{aviso}</p>
      ) : texto ? (
        <p className={`mt-1 text-3xl font-semibold tabular-nums ${cor}`}>{texto}</p>
      ) : (
        <p className="mt-1 text-3xl text-suave">
          <span aria-hidden="true">…</span>
          <span className="sr-only">Carregando</span>
        </p>
      )}
    </>
  )
  return (
    // relative: o texto sr-only fica preso no cartão
    <li className={`relative ${CARTAO}`}>
      {cartao.para && !erro ? (
        <Link to={cartao.para} className={`block h-full rounded-xl p-4 hover:bg-texto/5 ${FOCO}`}>
          {corpo}
        </Link>
      ) : (
        <div className="p-4">
          {corpo}
          {erro && aoTentar && (
            <button
              type="button"
              onClick={(e) => {
                manterFoco(e.currentTarget)
                aoTentar()
              }}
              className={`mt-1 min-h-11 cursor-pointer text-sm ${LINK}`}
            >
              Tentar novamente
            </button>
          )}
        </div>
      )}
    </li>
  )
}

// O texto diz a situação: a cor só reforça
const Situacao = ({ pendencia }: { pendencia: Pendencia }) => (
  <span className={`${ETIQUETA} ${pendencia.situacao === 'VENCIDO' ? 'bg-erro/10 text-erro' : 'bg-texto/5 text-suave'}`}>{quandoVence(pendencia.dias)}</span>
)

// As próprias pendências: sem o nome, que seria sempre o de quem está olhando
function MinhaLista({ pendencias }: { pendencias: Pendencia[] }) {
  if (pendencias.length === 0) return <p>Nada vencido nem a vencer nos próximos {PRAZO} dias.</p>
  return (
    <ul className={`divide-y divide-linha ${CARTAO}`}>
      {pendencias.map((p) => (
        <li key={`${p.tipo}-${p.vencimento}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
          <div className="min-w-0 wrap-anywhere">
            <p className="font-medium">{p.descricao}</p>
            <p className="text-sm text-suave tabular-nums">Até {data(p.vencimento)}</p>
          </div>
          <Situacao pendencia={p} />
        </li>
      ))}
    </ul>
  )
}

// Só ADMIN e RH abrem o cadastro do colaborador
function ListaAtencao({ pendencias, abreColaborador }: { pendencias: Pendencia[]; abreColaborador: boolean }) {
  if (pendencias.length === 0) return <p>Nada vencido nem a vencer nos próximos {PRAZO} dias.</p>
  return (
    <ul className={`divide-y divide-linha ${CARTAO}`}>
      {pendencias.map((p) => (
        <li key={`${p.colaboradorId}-${p.tipo}-${p.vencimento}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
          <div className="min-w-0 wrap-anywhere">
            <p className="font-medium">
              {abreColaborador ? (
                <Link to={`/colaboradores/${p.colaboradorId}`} className={LINK}>
                  {p.colaboradorNome}
                </Link>
              ) : (
                p.colaboradorNome
              )}
            </p>
            <p className="text-sm text-suave">{p.descricao}</p>
          </div>
          <Situacao pendencia={p} />
        </li>
      ))}
    </ul>
  )
}

function ListaProximos({ itens, hoje }: { itens: ItemCalendario[]; hoje: string }) {
  if (itens.length === 0) return <p>Nada marcado nos próximos 7 dias.</p>
  return (
    <ul className={`divide-y divide-linha ${CARTAO}`}>
      {itens.map((item, i) => (
        <li key={i} className="flex gap-4 px-4 py-3">
          <span className="w-20 shrink-0 text-suave tabular-nums">
            {item.inicio === hoje ? 'Hoje' : `${data(item.inicio).slice(0, 5)} ${diaDaSemana(item.inicio)}`}
          </span>
          <span className="min-w-0 wrap-anywhere">
            <span className="font-medium">{NOMES_ITENS[item.tipo]}:</span> {item.colaboradorNome ?? item.titulo}
            {item.horaInicio && `, às ${item.horaInicio}`}
            {item.fim !== item.inicio && `, até ${data(item.fim)}`}
          </span>
        </li>
      ))}
    </ul>
  )
}

// Resumo da tela inicial (RF07, RF08, RF10, RF42). Cada bloco carrega e falha sozinho
export default function Painel({ perfil }: { perfil: Perfil }) {
  const hoje = hojeLocal()
  const cartoes = cartoesDe(perfil)
  const tem = (tipo: TipoCartao) => cartoes.some((c) => c.tipo === tipo)
  const vePendencias = tem('VENCIDAS')

  // Só busca o que o perfil mostra: o resto a API recusaria
  const pendencias = useBusca(() => listarPendencias(PRAZO), 'pendencias', vePendencias, 'Não foi possível carregar as pendências.')
  const agenda = useBusca(
    async () => juntarMeses(await Promise.all(mesesDe(hoje).map((mes) => listarCalendario(mes))), hoje),
    hoje,
    true,
    'Não foi possível carregar os próximos dias.',
  )
  // Uma linha basta: o que interessa é o total
  const ativos = useBusca(() => listarColaboradores(new URLSearchParams({ ativo: 'true', porPagina: '1' })), 'ativos', tem('ATIVOS'))
  const banco = useBusca(meuBanco, 'banco', tem('BANCO'))
  // Só o funcionário: os outros perfis já têm a lista da equipe (RF42)
  const funcionario = perfil === 'FUNCIONARIO'
  const minhas = useBusca(minhasPendencias, 'minhas', funcionario, 'Não foi possível carregar as suas pendências.')

  const resumo = pendencias.dados && resumoPendencias(pendencias.dados)
  const proximos = agenda.dados && proximosDias(agenda.dados, hoje)
  // Pendências e agenda têm o "Tentar novamente" na lista logo abaixo
  const falhaPendencias = pendencias.erro && 'Não carregou.'
  const falhaAgenda = agenda.erro && 'Não carregou.'

  const conteudos: Record<TipoCartao, Conteudo> = {
    VENCIDAS: numero(resumo?.vencidas, falhaPendencias),
    A_VENCER: numero(resumo?.aVencer, falhaPendencias),
    FORA_HOJE: numero(agenda.dados && foraEm(agenda.dados, hoje).length, falhaAgenda),
    REUNIOES: numero(proximos?.filter((i) => i.tipo === 'REUNIAO').length, falhaAgenda),
    ATIVOS: numero(ativos.dados?.total, ativos.erro, ativos.recarregar),
    BANCO: banco.erro ? { erro: banco.erro, aoTentar: banco.recarregar } : (banco.dados ?? {}),
  }

  return (
    // @container: as colunas seguem a largura do painel, não da tela (o menu lateral ocupa espaço)
    <div className="@container space-y-6">
      <section aria-labelledby="titulo-resumo">
        <h2 id="titulo-resumo" className="sr-only">
          Resumo
        </h2>
        {/* Com 3 cartões em tela estreita, o primeiro ocupa a linha toda para não sobrar um buraco */}
        <ul
          className={`grid grid-cols-2 gap-3 ${cartoes.length === 3 ? '*:first:col-span-2 @lg:grid-cols-3 @lg:*:first:col-span-1' : '@2xl:grid-cols-4'}`}
        >
          {cartoes.map((cartao) => (
            <CartaoResumo key={cartao.tipo} cartao={cartao} conteudo={conteudos[cartao.tipo]} />
          ))}
        </ul>
      </section>

      {vePendencias && (
        <section aria-labelledby="titulo-atencao" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id="titulo-atencao" className="text-xl font-semibold">
              Precisa de atenção
            </h2>
            <Link to={`/pendencias?dias=${PRAZO}`} className={LINK}>
              Ver todas<span className="sr-only"> as pendências</span>
            </Link>
          </div>
          {pendencias.erro ? (
            <Falha mensagem={pendencias.erro} aoTentar={pendencias.recarregar} />
          ) : resumo ? (
            <ListaAtencao pendencias={resumo.primeiras} abreColaborador={podeAlterar(perfil)} />
          ) : (
            <p role="status">Carregando…</p>
          )}
        </section>
      )}

      {funcionario && (
        <section aria-labelledby="titulo-minhas" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id="titulo-minhas" className="text-xl font-semibold">
              Minhas pendências
            </h2>
            <Link to="/meus-dados" className={LINK}>
              Ver meus dados
            </Link>
          </div>
          {minhas.erro ? (
            <Falha mensagem={minhas.erro} aoTentar={minhas.recarregar} />
          ) : !minhas.dados ? (
            <p role="status">Carregando…</p>
          ) : minhas.dados.lista ? (
            <MinhaLista pendencias={minhas.dados.lista} />
          ) : (
            <p>{minhas.dados.aviso}</p>
          )}
        </section>
      )}

      <section aria-labelledby="titulo-proximos" className="space-y-3">
        <h2 id="titulo-proximos" className="text-xl font-semibold">
          Próximos 7 dias
        </h2>
        {agenda.erro ? (
          <Falha mensagem={agenda.erro} aoTentar={agenda.recarregar} />
        ) : proximos ? (
          <ListaProximos itens={proximos} hoje={hoje} />
        ) : (
          <p role="status">Carregando…</p>
        )}
      </section>
    </div>
  )
}
