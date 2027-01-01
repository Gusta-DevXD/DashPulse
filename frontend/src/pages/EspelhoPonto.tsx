import { useSearchParams } from 'react-router'
import { buscarBanco, buscarEspelho, buscarHorasDaEquipe, buscarMeuBanco, buscarMeuEspelho } from '../api/horas'
import BaixarPlanilha from '../components/BaixarPlanilha'
import Falha from '../components/Falha'
import PontoDoColaborador from '../components/PontoDoColaborador'
import SeletorColaborador from '../components/SeletorColaborador'
import SeletorMes from '../components/SeletorMes'
import Titulo from '../components/Titulo'
import { observacaoDoDia } from '../espelho'
import { CABECALHO, CARTAO, CELULA, FOCO, TABELA } from '../estilos'
import { data, hojeLocal } from '../formato'
import { planilhaDaEquipe, planilhaDoColaborador } from '../planilhaHoras'
import { diaDaSemana, ehMes, hhmm, mesDe, periodoDoMes, saldoHhmm } from '../tempo'
import { useBusca } from '../useBusca'

// "equipe": quem acompanha os colaboradores escolhe o colaborador; senão é o espelho de quem está logado.
// "podeAlterar": ADMIN e RH configuram o horário, o início do banco e os lançamentos
export default function EspelhoPonto({ equipe, podeAlterar }: { equipe: boolean; podeAlterar: boolean }) {
  const [endereco, setEndereco] = useSearchParams()
  const colaborador = equipe ? (endereco.get('colaborador') ?? '') : ''
  // Mês do endereço, só se for completo e válido (o "2026-13" digitado à mão volta ao mês atual)
  const mes = ehMes(endereco.get('mes') ?? '') ? endereco.get('mes')! : mesDe(hojeLocal())
  const mudar = (troca: Record<string, string>) => setEndereco({ colaborador, mes, ...troca }, { replace: true })
  const pronto = !equipe || !!colaborador
  const baixavel = equipe && mes <= mesDe(hojeLocal()) // um mês futuro ainda não tem horas

  const { de, ate } = periodoDoMes(mes)
  const espelho = useBusca(
    () => (equipe ? buscarEspelho(Number(colaborador), de, ate) : buscarMeuEspelho(de, ate)),
    `e#${colaborador}#${mes}`,
    pronto,
    'Não foi possível carregar o espelho.',
  )
  const banco = useBusca(() => (equipe ? buscarBanco(Number(colaborador)) : buscarMeuBanco()), `b#${colaborador}`, pronto, 'Não foi possível carregar o banco de horas.')
  const recarregarTudo = () => {
    espelho.recarregar()
    banco.recarregar()
  }

  const mesmaFalha = !!espelho.erro && espelho.erro === banco.erro // a mesma recusa nas duas buscas aparece uma vez só

  const e = espelho.dados
  return (
    <>
      <Titulo
        id="titulo-espelho"
        titulo={equipe ? 'Espelho de ponto' : 'Meu ponto'}
        subtitulo="Horas trabalhadas, extras e faltas de cada dia, comparadas com o horário de trabalho."
      />

      <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
        {equipe && <SeletorColaborador valor={colaborador} aoMudar={(id) => mudar({ colaborador: id })} />}
        <SeletorMes valor={mes} aoMudar={(novo) => mudar({ mes: novo })} />
      </div>

      {/* A key limpa um erro antigo quando o mês muda */}
      {baixavel && (
        <BaixarPlanilha
          key={mes}
          rotulo="Baixar planilha de todos"
          montar={async () => {
            const todos = await buscarHorasDaEquipe(mes)
            return todos.colaboradores.length ? planilhaDaEquipe(todos) : null
          }}
        />
      )}

      {!pronto && <p>Escolha um colaborador para ver o espelho.</p>}

      {pronto && !mesmaFalha && (
        <section aria-labelledby="titulo-banco" className={`${CARTAO} space-y-3 p-6`}>
          <h2 id="titulo-banco" className="text-xl font-semibold">
            Banco de horas
          </h2>
          {banco.erro ? (
            <Falha mensagem={banco.erro} aoTentar={banco.definitivo ? undefined : banco.recarregar} />
          ) : !banco.dados ? (
            <p role="status">Carregando…</p>
          ) : (
            <>
              <p className="text-3xl font-semibold tabular-nums">
                {/* O número grande sozinho não diz o que é; o leitor de tela lê "Saldo:" antes */}
                <span className="sr-only">Saldo: </span>
                {saldoHhmm(banco.dados.saldo)}
              </p>
              <dl className="grid gap-2 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-suave">Dias fechados</dt>
                  <dd className="tabular-nums">{saldoHhmm(banco.dados.saldoDias)}</dd>
                </div>
                <div>
                  <dt className="text-suave">Lançamentos</dt>
                  <dd className="tabular-nums">{saldoHhmm(banco.dados.saldoAjustes)}</dd>
                </div>
                <div>
                  <dt className="text-suave">Contado de</dt>
                  <dd className="tabular-nums">
                    {data(banco.dados.desde)} a {data(banco.dados.ate)}
                  </dd>
                </div>
              </dl>
            </>
          )}
        </section>
      )}

      {pronto &&
        (espelho.erro ? (
          <Falha mensagem={espelho.erro} aoTentar={espelho.definitivo ? undefined : mesmaFalha ? recarregarTudo : espelho.recarregar} />
        ) : !e ? (
          <p role="status">Carregando…</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 wrap-anywhere text-suave">
                {e.colaborador.nome}, horário {e.horario.nome}
              </p>
              {baixavel && <BaixarPlanilha rotulo="Baixar planilha" quem={e.colaborador.nome} montar={async () => planilhaDoColaborador(e)} />}
            </div>
            <div role="region" aria-labelledby="titulo-espelho" tabIndex={0} className={`${TABELA} ${FOCO}`}>
              <table className="w-full text-left">
                <thead className={CABECALHO}>
                  <tr>
                    <th scope="col" className={`${CELULA} font-medium`}>Dia</th>
                    <th scope="col" className={`${CELULA} font-medium`}>Marcações</th>
                    <th scope="col" className={`${CELULA} font-medium`}>Carga</th>
                    <th scope="col" className={`${CELULA} font-medium`}>Trabalhado</th>
                    <th scope="col" className={`${CELULA} font-medium`}>Extras</th>
                    <th scope="col" className={`${CELULA} font-medium`}>Faltas</th>
                    <th scope="col" className={`${CELULA} font-medium`}>Saldo</th>
                    <th scope="col" className={`${CELULA} font-medium`}>Observação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha">
                  {e.dias.map((d) => (
                    <tr key={d.data}>
                      <th scope="row" className={`${CELULA} whitespace-nowrap font-medium tabular-nums`}>
                        {data(d.data).slice(0, 5)} <span className="font-normal text-suave">{diaDaSemana(d.data)}</span>
                      </th>
                      <td className={`${CELULA} tabular-nums`}>{d.marcacoes.join(' ') || '—'}</td>
                      <td className={`${CELULA} tabular-nums`}>{hhmm(d.carga)}</td>
                      <td className={`${CELULA} tabular-nums`}>{hhmm(d.trabalhado)}</td>
                      <td className={`${CELULA} tabular-nums`}>{hhmm(d.extras)}</td>
                      <td className={`${CELULA} tabular-nums`}>{hhmm(d.faltas)}</td>
                      <td className={`${CELULA} tabular-nums`}>{saldoHhmm(d.saldo)}</td>
                      <td className={`${CELULA} text-sm`}>{observacaoDoDia(d)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-linha font-semibold">
                  <tr>
                    <th scope="row" className={CELULA}>Total</th>
                    <td className={CELULA} />
                    <td className={`${CELULA} tabular-nums`}>{hhmm(e.totais.carga)}</td>
                    <td className={`${CELULA} tabular-nums`}>{hhmm(e.totais.trabalhado)}</td>
                    <td className={`${CELULA} tabular-nums`}>{hhmm(e.totais.extras)}</td>
                    <td className={`${CELULA} tabular-nums`}>{hhmm(e.totais.faltas)}</td>
                    <td className={`${CELULA} tabular-nums`}>{saldoHhmm(e.totais.saldo)}</td>
                    <td className={CELULA} />
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        ))}

      {equipe && podeAlterar && colaborador && (
        <PontoDoColaborador
          colaboradorId={Number(colaborador)}
          horarioId={e?.horario.id}
          desde={banco.dados?.desde}
          aoMudar={recarregarTudo}
        />
      )}
    </>
  )
}
