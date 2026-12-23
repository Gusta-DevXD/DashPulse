import { useState } from 'react'
import type { ItemParaFechar, MesDeVales } from '../api/vales'
import { CARTAO, ERRO } from '../estilos'
import { contaDoItem, emReais, itemParaFechar, linhaDaPrevia, NADA, periodoDasFaltas, type Digitado } from '../fechamento'
import { data } from '../formato'
import { periodoDoMes } from '../tempo'
import Campo from './Campo'
import Confirmacao from './Confirmacao'

type Props = {
  mes: MesDeVales
  digitados: Record<number, Digitado>
  aoDigitar: (valeId: number, campos: Digitado) => void
  podeFechar: boolean
  enviando: boolean
  aoFechar: (itens: ItemParaFechar[]) => void
}

// O mês ainda aberto: a conta de cada vale, os ajustes e o botão de fechar
export default function PreviaVales({ mes, digitados, aoDigitar, podeFechar, enviando, aoFechar }: Props) {
  // Os erros só aparecem depois da primeira tentativa de fechar
  const [tentou, setTentou] = useState(false)

  const diasDoMes = Number(periodoDoMes(mes.mes).ate.slice(8))
  const linhas = mes.itens.map((item) => ({ item, ...linhaDaPrevia(item, digitados[item.valeId] ?? NADA, diasDoMes) }))
  const total = linhas.reduce((soma, l) => soma + (l.total ?? 0), 0)
  const pode = podeFechar && !mes.impedimento && linhas.length > 0

  // Abre a confirmação só com tudo certo; senão, o foco vai para o primeiro campo com problema
  function conferir() {
    setTentou(true)
    for (const l of linhas) {
      const campo = Object.keys(l.erros)[0]
      if (campo) {
        document.getElementById(`${campo}-${l.item.valeId}`)?.focus()
        return false
      }
    }
    return true
  }

  return (
    <section aria-labelledby="titulo-previa" className="space-y-4">
      <div>
        <h2 id="titulo-previa" className="text-xl font-semibold">
          Prévia: mês ainda aberto
        </h2>
        {linhas.length > 0 && <p className="text-suave">{periodoDasFaltas(mes)}</p>}
      </div>

      {mes.impedimento && <p className={`${CARTAO} p-4 font-medium`}>{mes.impedimento}</p>}

      {linhas.length === 0 ? (
        !mes.impedimento && <p>Ninguém recebe vale neste mês.</p>
      ) : (
        <>
          <ul className={`${CARTAO} divide-y divide-linha`}>
            {linhas.map(({ item, digitaDias, total, erros }) => {
              const id = item.valeId
              const digitado = digitados[id] ?? NADA
              const mudar = (campo: keyof Digitado) => (e: { target: { value: string } }) =>
                aoDigitar(id, { ...digitado, [campo]: e.target.value })
              const erro = (campo: keyof Digitado) => (tentou ? erros[campo] : undefined)
              return (
                <li key={id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-x-4">
                    <div id={`item-${id}`}>
                      <p className="font-medium wrap-anywhere">
                        {item.nome} <span className="font-normal text-suave">· {item.tipoNome}</span>
                      </p>
                      <p className="text-sm tabular-nums text-suave">
                        {contaDoItem(item)}
                        {digitaDias && ', sem horário cadastrado'}
                      </p>
                    </div>
                    <p className="font-semibold tabular-nums">{total === null ? 'Faltam os dias' : emReais(total)}</p>
                  </div>
                  {pode && (
                    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
                      {digitaDias && (
                        <div className="sm:w-32">
                          <Campo id={`dias-${id}`} rotulo="Dias" erro={erro('dias')} descricao={`item-${id}`}>
                            {(a) => <input {...a} inputMode="numeric" value={digitado.dias} onChange={mudar('dias')} />}
                          </Campo>
                        </div>
                      )}
                      <div className="sm:w-40">
                        <Campo id={`ajuste-${id}`} rotulo="Ajuste (R$)" erro={erro('ajuste')} descricao={`item-${id}`}>
                          {(a) => <input {...a} value={digitado.ajuste} onChange={mudar('ajuste')} />}
                        </Campo>
                      </div>
                      {/* O motivo só aparece quando há ajuste */}
                      {digitado.ajuste.trim() !== '' && (
                        <div className="sm:min-w-60 sm:flex-1">
                          <Campo id={`motivo-${id}`} rotulo="Motivo do ajuste" erro={erro('motivo')} descricao={`item-${id}`}>
                            {(a) => <input {...a} maxLength={200} value={digitado.motivo} onChange={mudar('motivo')} />}
                          </Campo>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>

          <p className="text-lg">
            Total do mês: <strong className="tabular-nums">{emReais(total)}</strong>
            {linhas.some((l) => l.total === null) && <span className="text-suave"> (sem os itens em que faltam os dias)</span>}
          </p>
        </>
      )}

      {pode && (
        <div className="space-y-3">
          <p className="text-sm text-suave">
            No ajuste, use o sinal de menos para descontar, como -5,50. O que for digitado aqui só é guardado ao fechar o mês.
          </p>
          <p role="alert" className={`${ERRO} empty:hidden`}>
            {tentou && linhas.some((l) => Object.keys(l.erros).length > 0) && 'Há campos para corrigir acima.'}
          </p>
          <Confirmacao
            botao="Fechar mês"
            pergunta={`Fechar ${data(mes.mes)} com o total de ${emReais(total)}? Os valores ficam guardados e não mudam com o cadastro.`}
            sim="Sim, fechar"
            enviando={enviando}
            antes={conferir}
            aoConfirmar={() => conferir() && aoFechar(linhas.map((l) => itemParaFechar(l.item, l)))}
          />
        </div>
      )}
    </section>
  )
}
