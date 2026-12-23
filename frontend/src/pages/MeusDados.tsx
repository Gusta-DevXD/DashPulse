import type { ReactNode } from 'react'
import { buscarMeusDados, type MeusDados as Dados } from '../api/meu'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { CARTAO, ETIQUETA } from '../estilos'
import { data, dinheiro, hojeLocal } from '../formato'
import { textoDoPeriodo } from '../meusDados'
import { useBusca } from '../useBusca'

// Listas em vez de tabelas: cabem em 360 px sem rolar de lado
const LISTA = `divide-y divide-linha ${CARTAO}`
const LINHA = 'flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3'

function Secao({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-xl font-semibold">
        {titulo}
      </h2>
      {children}
    </section>
  )
}

function Cadastro({ cadastro }: { cadastro: Dados['cadastro'] }) {
  const estagio = cadastro.tipoContrato === 'ESTAGIO'
  const campos = [
    ['Nome', cadastro.nome],
    ['Cargo', cadastro.cargo],
    ['Admissão', data(cadastro.dataAdmissao)],
    ['Contrato', estagio ? 'Estágio' : 'CLT'],
    ...(cadastro.dataFim ? [['Fim do contrato', data(cadastro.dataFim)]] : []),
    [estagio ? 'Bolsa' : 'Salário', dinheiro(cadastro.salario)],
  ]
  return (
    <dl className={`grid gap-4 p-4 sm:grid-cols-2 ${CARTAO}`}>
      {campos.map(([nome, valor]) => (
        <div key={nome} className="min-w-0 wrap-anywhere">
          <dt className="text-sm text-suave">{nome}</dt>
          <dd className="font-medium tabular-nums">{valor}</dd>
        </div>
      ))}
    </dl>
  )
}

// O saldo é regra da CLT: o estágio só vê o que foi registrado
function Ferias({ ferias, clt }: { ferias: Dados['ferias']; clt: boolean }) {
  const hoje = hojeLocal()
  return (
    <>
      {clt &&
        (ferias.periodos.length === 0 ? (
          <p>Nenhum saldo de férias com prazo aberto.</p>
        ) : (
          <ul aria-label="Saldo de férias" className={LISTA}>
            {ferias.periodos.map((p) => (
              <li key={p.inicio} className="px-4 py-3">
                <p className="font-medium tabular-nums">
                  Período de {data(p.inicio)} a {data(p.fim)}
                </p>
                <p className="text-sm tabular-nums">{textoDoPeriodo(p, hoje)}</p>
              </li>
            ))}
          </ul>
        ))}
      {clt && <p className="text-sm text-suave">Calculado pelo que o RH registrou.</p>}

      <h3 id="titulo-ferias-registradas" className="text-lg font-semibold">
        Férias registradas
      </h3>
      {ferias.historico.length === 0 ? (
        <p>Nenhuma férias registrada.</p>
      ) : (
        <ul aria-labelledby="titulo-ferias-registradas" className={LISTA}>
          {ferias.historico.map((f) => (
            <li key={f.inicio} className={LINHA}>
              <span className="tabular-nums">
                {data(f.inicio)} a {data(f.fim)}
              </span>
              <span className="text-sm text-suave">{f.dias === 1 ? '1 dia' : `${f.dias} dias`}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function Faltas({ faltas }: { faltas: Dados['faltas'] }) {
  if (faltas.length === 0) return <p>Nenhuma falta registrada.</p>
  return (
    <ul className={LISTA}>
      {faltas.map((f) => (
        <li key={f.data} className="px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="font-medium tabular-nums">{data(f.data)}</p>
            {/* O texto diz a situação: a cor só reforça */}
            <span className={`${ETIQUETA} ${f.justificada ? 'bg-texto/5 text-suave' : 'bg-erro/10 text-erro'}`}>
              {f.justificada ? 'Justificada' : 'Sem justificativa'}
            </span>
          </div>
          {/* Embaixo, na largura toda: um motivo comprido não empurra a etiqueta */}
          {f.motivo && <p className="text-sm text-suave wrap-anywhere">{f.motivo}</p>}
        </li>
      ))}
    </ul>
  )
}

function Vales({ vales }: { vales: Dados['vales'] }) {
  if (vales.length === 0) return <p>Nenhum vale em mês fechado.</p>
  return (
    <ul className={LISTA}>
      {vales.map((v, i) => (
        <li key={i} className={LINHA}>
          {/* Um nome comprido quebra aqui. Sem espaço nem para ele, o valor desce, ainda à direita */}
          <div className="min-w-28 flex-1 wrap-anywhere">
            <p className="font-medium">{v.tipoNome}</p>
            {/* data() de "2026-11" dá "11/2026" */}
            <p className="text-sm text-suave tabular-nums">{data(v.mes)}</p>
          </div>
          <div className="ml-auto text-right tabular-nums">
            <p className="font-medium">{dinheiro(v.total)}</p>
            <p className="text-sm text-suave">{v.pagoEm ? `Pago em ${data(v.pagoEm)}` : 'Não pago'}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

// Os dados de quem está logado (RF42), só para consulta
export default function MeusDados() {
  const { dados, erro, definitivo, recarregar } = useBusca(buscarMeusDados, 'meus-dados', true, 'Não foi possível carregar os seus dados.')

  return (
    <>
      <Titulo titulo="Meus dados" subtitulo="Seu cadastro, férias, faltas e vales. Se algo estiver errado, fale com o RH." />
      {erro ? (
        // Usuário sem colaborador: tentar de novo dá o mesmo
        <Falha mensagem={erro} aoTentar={definitivo ? undefined : recarregar} />
      ) : !dados ? (
        <p role="status">Carregando…</p>
      ) : (
        <>
          <Secao id="titulo-cadastro" titulo="Cadastro">
            <Cadastro cadastro={dados.cadastro} />
          </Secao>
          <Secao id="titulo-ferias" titulo="Férias">
            <Ferias ferias={dados.ferias} clt={dados.cadastro.tipoContrato === 'CLT'} />
          </Secao>
          <Secao id="titulo-faltas" titulo="Faltas">
            <Faltas faltas={dados.faltas} />
          </Secao>
          <Secao id="titulo-vales" titulo="Vales">
            <Vales vales={dados.vales} />
          </Secao>
        </>
      )}
    </>
  )
}
