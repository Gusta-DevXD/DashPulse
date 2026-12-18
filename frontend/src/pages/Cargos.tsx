import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ApiError } from '../api/api'
import { listarCargos, type Cargo } from '../api/cargos'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { dinheiro } from '../formato'
import { BOTAO, CABECALHO, CELULA, FOCO, TABELA } from '../estilos'

// Fora do componente, a função é sempre a mesma: o foco vai para o aviso uma vez só
const focar = (elemento: HTMLElement | null) => elemento?.focus()

export default function Cargos({ podeAlterar }: { podeAlterar: boolean }) {
  // Aviso deixado pelo formulário ("Cargo criado.")
  const aviso: string | undefined = useLocation().state?.aviso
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
      <Titulo id="titulo-cargos" titulo="Cargos" subtitulo="Funções cadastradas na empresa.">
        {podeAlterar && (
          <Link to="/cargos/novo" className={`${BOTAO} inline-flex items-center ${FOCO}`}>
            Novo cargo
          </Link>
        )}
      </Titulo>

      {/* Recebe o foco ao voltar do formulário, para o leitor de tela ler */}
      {aviso && (
        <p ref={focar} tabIndex={-1} role="status" className={`rounded-md border border-principal bg-principal-fraca p-3 ${FOCO}`}>
          {aviso}
        </p>
      )}

      {erro ? (
        <Falha
          mensagem={erro}
          aoTentar={() => {
            setErro('')
            carregar()
          }}
        />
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
          className={`${TABELA} ${FOCO}`}
        >
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Cargo
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Carga semanal
                </th>
                {temSalario && (
                  <th scope="col" className={`${CELULA} font-medium hidden text-right sm:table-cell`}>
                    Salário de referência
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {cargos.map((cargo) => (
                <tr key={cargo.id}>
                  <th scope="row" className={`${CELULA} font-medium`}>
                    {podeAlterar ? (
                      <Link to={`/cargos/${cargo.id}`} className={`text-principal underline underline-offset-4 ${FOCO}`}>
                        {cargo.nome}
                      </Link>
                    ) : (
                      cargo.nome
                    )}
                    {/* wrap-anywhere: um texto longo sem espaços não estica a tabela */}
                    {cargo.descricao && <span className="block text-sm font-normal wrap-anywhere text-suave">{cargo.descricao}</span>}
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
