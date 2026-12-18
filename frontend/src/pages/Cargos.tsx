import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../api/api'
import { listarCargos, type Cargo } from '../api/cargos'
import { dinheiro } from '../formato'
import { BOTAO, ERRO, FOCO } from '../estilos'

const CELULA = 'px-4 py-3 align-top'

export default function Cargos() {
  // null: ainda carregando
  const [cargos, setCargos] = useState<Cargo[] | null>(null)
  const [erro, setErro] = useState('')

  const carregar = useCallback(() => {
    listarCargos().then(setCargos, (falha) =>
      setErro(falha instanceof ApiError ? falha.message : 'Não foi possível carregar os cargos.'),
    )
  }, [])

  useEffect(carregar, [carregar])

  // A API não manda o salário a quem não pode ver (GESTOR): sem ele, a coluna não aparece
  const temSalario = cargos?.some((cargo) => cargo.salarioReferencia !== undefined)

  return (
    <>
      <h1 id="titulo-cargos" className="text-3xl font-semibold">
        Cargos
      </h1>

      {erro ? (
        <div className="space-y-4">
          <p role="alert" className={ERRO}>
            {erro}
          </p>
          <button
            type="button"
            onClick={() => {
              setErro('')
              carregar()
            }}
            className={`${BOTAO} ${FOCO}`}
          >
            Tentar novamente
          </button>
        </div>
      ) : !cargos ? (
        <p role="status">Carregando…</p>
      ) : cargos.length === 0 ? (
        <p>Nenhum cargo cadastrado.</p>
      ) : (
        // Em tela estreita a tabela rola de lado; o tabIndex deixa rolar pelo teclado
        <div
          role="region"
          aria-labelledby="titulo-cargos"
          tabIndex={0}
          className={`overflow-x-auto rounded-xl border border-black/15 bg-white dark:border-green-500/30 dark:bg-neutral-950 ${FOCO}`}
        >
          <table className="w-full text-left">
            <thead className="border-b border-black/15 dark:border-green-500/30">
              <tr>
                <th scope="col" className={CELULA}>
                  Cargo
                </th>
                <th scope="col" className={CELULA}>
                  Carga semanal
                </th>
                {temSalario && (
                  <th scope="col" className={`${CELULA} hidden text-right sm:table-cell`}>
                    Salário de referência
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10 dark:divide-green-500/20">
              {cargos.map((cargo) => (
                <tr key={cargo.id}>
                  <th scope="row" className={`${CELULA} font-medium`}>
                    {cargo.nome}
                    {/* wrap-anywhere: um texto longo sem espaços não estica a tabela */}
                    {cargo.descricao && <span className="block text-sm font-normal wrap-anywhere opacity-70">{cargo.descricao}</span>}
                    {/* No celular a coluna do salário não cabe: o valor vem abaixo do nome */}
                    {cargo.salarioReferencia !== undefined && (
                      <span className="block text-sm font-normal tabular-nums sm:hidden">
                        <span className="sr-only">Salário de referência: </span>
                        {dinheiro(cargo.salarioReferencia)}
                      </span>
                    )}
                  </th>
                  <td className={`${CELULA} whitespace-nowrap`}>{cargo.cargaHorariaSemanal} h</td>
                  {temSalario && (
                    <td className={`${CELULA} hidden text-right whitespace-nowrap tabular-nums sm:table-cell`}>
                      {cargo.salarioReferencia !== undefined && dinheiro(cargo.salarioReferencia)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
