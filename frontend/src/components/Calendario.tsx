import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { listarCalendario, NOMES_ITENS, type ItemCalendario, type TipoItem } from '../api/calendario'
import { diaPorExtenso, itensPorDia, nomeDoMes, ordenarTipos, rotuloDoDia, semanasDoMes, textoCurto } from '../calendarioMes'
import { CARTAO, FOCO } from '../estilos'
import { data, hojeLocal } from '../formato'
import { ehMes, mesDe } from '../tempo'
import { useBusca } from '../useBusca'
import Falha from './Falha'
import SeletorMes from './SeletorMes'

// Classes escritas por inteiro, para o Tailwind encontrá-las
const COR: Record<TipoItem, string> = {
  FERIADO: 'bg-feriado',
  REUNIAO: 'bg-reuniao',
  FERIAS: 'bg-ferias',
  AFASTAMENTO: 'bg-afastamento',
  EXAME: 'bg-exame',
}
const SEMANA = [
  ['Dom', 'domingo'],
  ['Seg', 'segunda-feira'],
  ['Ter', 'terça-feira'],
  ['Qua', 'quarta-feira'],
  ['Qui', 'quinta-feira'],
  ['Sex', 'sexta-feira'],
  ['Sáb', 'sábado'],
] as const

// Os itens de um dia, com o tipo escrito e os detalhes
function ListaDoDia({ itens }: { itens: ItemCalendario[] }) {
  return (
    <ul className="mt-2 space-y-2">
      {itens.map((item, i) => (
        <li key={i} className="flex gap-3">
          <span aria-hidden="true" className={`mt-1.5 size-2.5 shrink-0 rounded-full ${COR[item.tipo]}`} />
          <div className="min-w-0 wrap-anywhere">
            <p>
              <span className="font-medium">{NOMES_ITENS[item.tipo]}:</span> {item.colaboradorNome ?? item.titulo}
            </p>
            {item.tipo === 'REUNIAO' && (
              <p className="text-sm text-suave tabular-nums">
                {item.horaInicio} às {item.horaFim}
                {item.local && ` · ${item.local}`}
              </p>
            )}
            {item.inicio !== item.fim && (
              <p className="text-sm text-suave tabular-nums">
                De {data(item.inicio)} a {data(item.fim)}
              </p>
            )}
            {item.motivo && <p className="text-sm text-suave">Motivo: {item.motivo}</p>}
          </div>
        </li>
      ))}
    </ul>
  )
}

// Calendário do mês na tela inicial. O que aparece depende do perfil: quem filtra é a API
export default function Calendario() {
  const [endereco, setEndereco] = useSearchParams()
  const hoje = hojeLocal()
  // O mês fica no endereço: o "voltar" do navegador o mantém
  const mes = ehMes(endereco.get('mes') ?? '') ? endereco.get('mes')! : mesDe(hoje)
  const { dados: itens, erro, recarregar } = useBusca(() => listarCalendario(mes), mes, true, 'Não foi possível carregar o calendário.')

  // Dia aberto embaixo da grade. Num mês novo, começa em hoje (se for o mês atual)
  const [escolha, setEscolha] = useState<{ mes: string; dia: string }>()
  const dia = escolha?.mes === mes ? escolha.dia : mesDe(hoje) === mes ? hoje : null

  // O React Compiler guarda este cálculo entre as renderizações
  const porDia = itensPorDia(itens ?? [], mes)
  const diasComItens = [...porDia.keys()].sort()
  const tipos = ordenarTipos((itens ?? []).map((i) => i.tipo))
  const doDia = dia ? (porDia.get(dia) ?? []) : []

  return (
    // @container: a grade aparece pela largura do calendário, não da tela (o menu lateral ocupa espaço)
    <section aria-labelledby="titulo-calendario" className="@container space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="titulo-calendario" className="text-xl font-semibold">
          Calendário <span className="font-normal text-suave">· {nomeDoMes(mes)}</span>
        </h2>
        <div className="w-full max-w-xs">
          <SeletorMes valor={mes} aoMudar={(novo) => setEndereco({ mes: novo }, { replace: true })} />
        </div>
      </div>

      {erro ? (
        <Falha mensagem={erro} aoTentar={recarregar} />
      ) : !itens ? (
        <p role="status">Carregando…</p>
      ) : (
        <>
          {tipos.length > 0 && (
            <ul aria-label="Legenda das cores" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-suave">
              {tipos.map((tipo) => (
                <li key={tipo} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={`size-2.5 rounded-full ${COR[tipo]}`} />
                  {NOMES_ITENS[tipo]}
                </li>
              ))}
            </ul>
          )}

          {/* Calendário largo: a grade do mês e, embaixo, o dia escolhido */}
          <div className="hidden space-y-4 @xl:block">
            {/* relative: o texto sr-only fica preso na caixa */}
            <div className={`relative overflow-hidden ${CARTAO}`}>
              <table className="w-full table-fixed">
                <caption className="sr-only">Calendário de {nomeDoMes(mes)}</caption>
                <thead className="text-sm text-suave">
                  <tr>
                    {SEMANA.map(([curto, nome]) => (
                      <th key={curto} scope="col" className="py-2 font-medium">
                        <span aria-hidden="true">{curto}</span>
                        <span className="sr-only">{nome}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {semanasDoMes(mes).map((semana, s) => (
                    <tr key={s}>
                      {semana.map((d, i) => {
                        const lista = d ? (porDia.get(d) ?? []) : []
                        return (
                          <td key={i} className="h-28 border-t border-linha p-1 align-top not-first:border-l">
                            {d && (
                              <button
                                type="button"
                                aria-label={rotuloDoDia(d, lista.length, hoje)}
                                aria-pressed={d === dia}
                                onClick={() => setEscolha({ mes, dia: d })}
                                className={`flex size-full cursor-pointer flex-col gap-1 rounded-md p-1 text-left hover:bg-texto/5 ${d === dia ? 'bg-principal-fraca' : ''} ${FOCO}`}
                              >
                                {/* Hoje fica num círculo */}
                                <span
                                  className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-sm tabular-nums ${d === hoje ? 'bg-principal font-semibold text-sobre-principal' : ''}`}
                                >
                                  {Number(d.slice(8))}
                                </span>
                                {lista.slice(0, 3).map((item, j) => (
                                  <span key={j} className="flex w-full items-center gap-1 text-xs">
                                    <span className={`size-2 shrink-0 rounded-full ${COR[item.tipo]}`} />
                                    <span className="min-w-0 truncate">{textoCurto(item)}</span>
                                  </span>
                                ))}
                                {lista.length > 3 && <span className="text-xs text-suave">+{lista.length - 3}</span>}
                              </button>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* O leitor de tela lê o dia escolhido quando ele muda */}
            <div aria-live="polite" className={`${CARTAO} p-4`}>
              {dia ? (
                <>
                  <h3 className="font-semibold first-letter:uppercase">{diaPorExtenso(dia)}</h3>
                  {doDia.length > 0 ? <ListaDoDia itens={doDia} /> : <p className="mt-1 text-suave">Nada marcado neste dia.</p>}
                </>
              ) : (
                <p className="text-suave">Escolha um dia para ver o que está marcado.</p>
              )}
            </div>
          </div>

          {/* Calendário estreito: só os dias com algo marcado */}
          <div className="@xl:hidden">
            {diasComItens.length === 0 ? (
              <p>Nada marcado neste mês.</p>
            ) : (
              <ol className="space-y-3">
                {diasComItens.map((d) => (
                  <li key={d} className={`${CARTAO} p-4`}>
                    <h3 className="font-semibold first-letter:uppercase">
                      {diaPorExtenso(d)}
                      {d === hoje && <span className="font-normal text-suave"> (hoje)</span>}
                    </h3>
                    <ListaDoDia itens={porDia.get(d)!} />
                  </li>
                ))}
              </ol>
            )}
          </div>
        </>
      )}
    </section>
  )
}
