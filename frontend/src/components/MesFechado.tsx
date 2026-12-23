import { useState } from 'react'
import { Link } from 'react-router'
import type { MesDeVales } from '../api/vales'
import { BOTAO, BOTAO_SECUNDARIO, CABECALHO, CELULA, ERRO, FOCO, TABELA } from '../estilos'
import { centavos, contaDoItem, csvDoMes, emReais, periodoDasFaltas } from '../fechamento'
import { data, dataHora, dinheiro, hojeLocal } from '../formato'
import { salvarArquivo } from '../salvarArquivo'
import Campo from './Campo'
import Confirmacao from './Confirmacao'

type Props = {
  mes: MesDeVales
  podeFechar: boolean
  enviando: boolean
  aoPagar: (itens: number[], pagoEm: string | null) => void
  aoReabrir: () => void
}

const situacao = (pagoEm: string | null) => (pagoEm ? `Pago em ${data(pagoEm)}` : 'Não pago')

// Área de toque de 44 px em volta da caixa de marcar
const MARCA = 'flex size-11 cursor-pointer items-center justify-center'

// O mês já fechado: totais, pagamento, planilha e reabertura
export default function MesFechado({ mes, podeFechar, enviando, aoPagar, aoReabrir }: Props) {
  const [marcados, setMarcados] = useState<number[]>([])
  const [pagamento, setPagamento] = useState(hojeLocal())
  const [erroMarca, setErroMarca] = useState('')
  const [erroData, setErroData] = useState<string>()

  const soma = (itens: MesDeVales['itens']) => itens.reduce((total, i) => total + centavos(i.total!), 0)
  const total = soma(mes.itens)
  const pago = soma(mes.itens.filter((i) => i.pagoEm))
  const todos = mes.itens.map((i) => i.id!)

  function pagar(pagoEm: string | null) {
    setErroMarca(marcados.length ? '' : 'Marque pelo menos um vale na lista.')
    const semData = pagoEm === '' ? 'Informe a data.' : pagoEm && pagoEm > hojeLocal() ? 'A data não pode ser futura.' : undefined
    setErroData(semData)
    if (marcados.length && !semData) aoPagar(marcados, pagoEm)
  }

  return (
    <section aria-labelledby="titulo-fechado" className="space-y-4">
      <div>
        <h2 id="titulo-fechado" className="text-xl font-semibold">
          Mês fechado
        </h2>
        <p className="wrap-anywhere text-suave">
          Em {dataHora(mes.fechadoEm!)}, por {mes.fechadoPor}. {periodoDasFaltas(mes)}
        </p>
      </div>

      <dl className="flex flex-wrap gap-x-8 gap-y-2">
        {[['Total', total], ['Pago', pago], ['A pagar', total - pago]].map(([nome, valor]) => (
          <div key={nome}>
            <dt className="text-sm text-suave">{nome}</dt>
            <dd className="text-xl font-semibold tabular-nums">{emReais(valor as number)}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-start gap-3">
        <button
          type="button"
          onClick={() => salvarArquivo(new Blob([csvDoMes(mes.itens)], { type: 'text/csv;charset=utf-8' }), `vales-${mes.mes}.csv`)}
          className={`${BOTAO_SECUNDARIO} ${FOCO}`}
        >
          Baixar planilha (CSV)
        </button>
        {podeFechar && mes.podeReabrir && (
          <Confirmacao
            botao="Reabrir mês"
            pergunta={`Reabrir ${data(mes.mes)}? Os valores fechados são apagados e o mês volta a ser calculado.`}
            sim="Sim, reabrir"
            enviando={enviando}
            aoConfirmar={aoReabrir}
            className={BOTAO_SECUNDARIO}
          />
        )}
      </div>
      {podeFechar && !mes.podeReabrir && (
        <p className="text-sm text-suave">Só o último mês fechado, sem nenhum pagamento marcado, pode ser reaberto.</p>
      )}

      {podeFechar && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-44">
              <Campo id="pago-em" rotulo="Data do pagamento" erro={erroData}>
                {(a) => <input {...a} type="date" max={hojeLocal()} value={pagamento} onChange={(e) => setPagamento(e.target.value)} />}
              </Campo>
            </div>
            <button type="button" aria-disabled={enviando} onClick={() => pagar(pagamento)} className={`${BOTAO} ${FOCO}`}>
              Marcar como pago
            </button>
            <button type="button" aria-disabled={enviando} onClick={() => pagar(null)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Desmarcar pagamento
            </button>
          </div>
          <p role="alert" className={`${ERRO} empty:hidden`}>
            {erroMarca}
          </p>
        </div>
      )}

      <div role="region" aria-labelledby="titulo-fechado" tabIndex={0} className={`${TABELA} ${FOCO}`}>
        <table className="w-full text-left">
          <thead className={CABECALHO}>
            <tr>
              {podeFechar && (
                <th scope="col" className="pl-2">
                  <label className={MARCA}>
                    <span className="sr-only">Marcar todos</span>
                    <input
                      type="checkbox"
                      className={`size-5 ${FOCO}`}
                      checked={marcados.length === todos.length}
                      onChange={(e) => setMarcados(e.target.checked ? todos : [])}
                    />
                  </label>
                </th>
              )}
              <th scope="col" className={`${CELULA} font-medium`}>Colaborador e vale</th>
              <th scope="col" className={`${CELULA} hidden text-right font-medium sm:table-cell`}>Total e pagamento</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linha">
            {mes.itens.map((item) => (
              <tr key={item.id}>
                {podeFechar && (
                  <td className="pl-2 pt-1 align-top">
                    <label className={MARCA}>
                      <span className="sr-only">
                        Marcar {item.tipoNome} de {item.nome}
                      </span>
                      <input
                        type="checkbox"
                        className={`size-5 ${FOCO}`}
                        checked={marcados.includes(item.id!)}
                        onChange={(e) => setMarcados(e.target.checked ? [...marcados, item.id!] : marcados.filter((id) => id !== item.id))}
                      />
                    </label>
                  </td>
                )}
                <th scope="row" className={`${CELULA} font-medium`}>
                  <Link to={`/colaboradores/${item.colaboradorId}/vales`} className={`text-principal underline underline-offset-4 wrap-anywhere ${FOCO}`}>
                    {item.nome}
                  </Link>
                  <span className="block text-sm font-normal tabular-nums text-suave">
                    {item.tipoNome}: {contaDoItem(item)}
                  </span>
                  <span className="mt-1 block tabular-nums sm:hidden">
                    {dinheiro(item.total!)} <span className="text-sm font-normal text-suave">· {situacao(item.pagoEm)}</span>
                  </span>
                </th>
                <td className={`${CELULA} hidden text-right whitespace-nowrap tabular-nums sm:table-cell`}>
                  {dinheiro(item.total!)}
                  <span className="block text-sm text-suave">{situacao(item.pagoEm)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
