import { useEffect, useState } from 'react'
import { ApiError } from '../api/api'
import { listarHistorico, type EntradaHistorico } from '../api/cargos'
import { CABECALHO, CELULA, ERRO, FOCO, TABELA } from '../estilos'
import { dataHora } from '../formato'
import { textosDe } from '../historicoCargo'

type Resultado = { erro?: string; dados?: EntradaHistorico[] }

// Histórico de alterações de um cargo (RF16), do mais novo para o mais antigo
export default function HistoricoCargo({ id }: { id: string }) {
  const [resultado, setResultado] = useState<Resultado>()

  useEffect(() => {
    let vale = true
    listarHistorico(id).then(
      (dados) => vale && setResultado({ dados }),
      (falha) => vale && setResultado({ erro: falha instanceof ApiError ? falha.message : 'Não foi possível carregar o histórico.' }),
    )
    return () => {
      vale = false
    }
  }, [id])

  const dados = resultado?.dados

  return (
    <section aria-labelledby="titulo-historico" className="space-y-3 border-t border-linha pt-6">
      <h2 id="titulo-historico" className="text-xl font-semibold">
        Histórico de alterações
      </h2>

      <p role="status" className="text-suave empty:hidden">
        {!resultado ? 'Carregando…' : dados?.length === 0 && 'Nenhuma alteração registrada.'}
      </p>
      {resultado?.erro && (
        <p role="alert" className={ERRO}>
          {resultado.erro}
        </p>
      )}

      {dados && dados.length > 0 && (
        <div role="region" aria-labelledby="titulo-historico" tabIndex={0} className={`${TABELA} ${FOCO}`}>
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={`${CELULA} font-medium`}>Quando</th>
                <th scope="col" className={`${CELULA} hidden font-medium sm:table-cell`}>Quem</th>
                <th scope="col" className={`${CELULA} font-medium`}>O que mudou</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {dados.map((entrada, i) => (
                <tr key={i}>
                  <td className={`${CELULA} min-w-36 tabular-nums`}>
                    {dataHora(entrada.quando)}
                    {/* Em tela estreita, quem mudou fica embaixo da data */}
                    <span className="block text-sm break-all text-suave sm:hidden">{entrada.autor}</span>
                  </td>
                  <td className={`${CELULA} hidden sm:table-cell`}>{entrada.autor}</td>
                  <td className={`${CELULA} min-w-40 wrap-anywhere`}>
                    <ul>
                      {textosDe(entrada).map((texto) => (
                        <li key={texto}>{texto}</li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
