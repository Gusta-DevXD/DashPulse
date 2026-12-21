import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ApiError } from '../api/api'
import { listarAusencias, NOMES_TIPOS, type Ausencia, type TipoAusencia } from '../api/ausencias'
import Aviso from '../components/Aviso'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { data } from '../formato'
import { BOTAO, CABECALHO, CAMPO, CELULA, FOCO, TABELA } from '../estilos'

// Tipo vindo do endereço; valor estranho vira "todos"
const tipoDe = (valor: string | null): TipoAusencia | '' => (valor && valor in NOMES_TIPOS ? (valor as TipoAusencia) : '')

type Resultado = { chave: string; erro?: string; ausencias?: Ausencia[] }

// Férias e afastamentos. O GESTOR consulta sem o motivo e sem alterar
export default function Ausencias({ podeAlterar }: { podeAlterar: boolean }) {
  // Aviso deixado pelo formulário ("Ausência criada.")
  const aviso: string | undefined = useLocation().state?.aviso
  const [endereco, setEndereco] = useSearchParams()
  const tipo = tipoDe(endereco.get('tipo'))
  const [tentativa, setTentativa] = useState(0)
  const [resultado, setResultado] = useState<Resultado>()

  // Enquanto a chave do resultado não for a do filtro atual, está carregando
  const chave = `${tipo}#${tentativa}`
  const atual = resultado?.chave === chave ? resultado : undefined

  useEffect(() => {
    // Uma resposta antiga, que chegue depois de outro filtro, é descartada
    let vale = true
    listarAusencias(new URLSearchParams(tipo ? { tipo } : {})).then(
      (ausencias) => vale && setResultado({ chave, ausencias }),
      (falha) =>
        vale && setResultado({ chave, erro: falha instanceof ApiError ? falha.message : 'Não foi possível carregar as ausências.' }),
    )
    return () => {
      vale = false
    }
  }, [tipo, chave])

  const ausencias = atual?.ausencias
  // A API não manda o motivo a quem não pode ver (GESTOR): sem ele, a coluna não aparece
  const temMotivo = ausencias?.some((a) => a.motivo !== undefined)

  return (
    <>
      <Titulo id="titulo-ausencias" titulo="Férias e afastamentos" subtitulo="Períodos em que os colaboradores estão fora do trabalho.">
        {podeAlterar && (
          <Link to="/ausencias/nova" className={`${BOTAO} inline-flex items-center ${FOCO}`}>
            Nova ausência
          </Link>
        )}
      </Titulo>

      {aviso && <Aviso texto={aviso} />}

      {/* O filtro fica no endereço: o "voltar" do navegador o mantém */}
      <div className="max-w-xs space-y-1.5">
        <label htmlFor="filtro-tipo" className="block font-medium">
          Tipo
        </label>
        <select
          id="filtro-tipo"
          value={tipo}
          onChange={(e) => setEndereco(e.target.value ? { tipo: e.target.value } : {})}
          className={`${CAMPO} cursor-pointer ${FOCO}`}
        >
          <option value="">Todos</option>
          {Object.entries(NOMES_TIPOS).map(([valor, nome]) => (
            <option key={valor} value={valor}>
              {nome}
            </option>
          ))}
        </select>
      </div>

      {atual?.erro ? (
        <Falha mensagem={atual.erro} aoTentar={() => setTentativa((n) => n + 1)} />
      ) : !ausencias ? (
        <p role="status">Carregando…</p>
      ) : ausencias.length === 0 ? (
        <p>{tipo ? 'Nenhuma ausência desse tipo.' : 'Nenhuma ausência registrada.'}</p>
      ) : (
        // Em tela estreita a tabela rola de lado; o tabIndex deixa rolar pelo teclado
        <div role="region" aria-labelledby="titulo-ausencias" tabIndex={0} className={`${TABELA} ${FOCO}`}>
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Colaborador
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Tipo
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Início
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Fim
                </th>
                <th scope="col" className={`${CELULA} font-medium text-right`}>
                  Dias
                </th>
                {temMotivo && (
                  <th scope="col" className={`${CELULA} font-medium`}>
                    Motivo
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {ausencias.map((ausencia) => (
                <tr key={ausencia.id}>
                  <th scope="row" className={`${CELULA} font-medium wrap-anywhere`}>
                    {podeAlterar ? (
                      <Link to={`/ausencias/${ausencia.id}`} className={`text-principal underline underline-offset-4 ${FOCO}`}>
                        {ausencia.colaboradorNome}
                      </Link>
                    ) : (
                      ausencia.colaboradorNome
                    )}
                  </th>
                  <td className={CELULA}>{NOMES_TIPOS[ausencia.tipo]}</td>
                  <td className={`${CELULA} whitespace-nowrap tabular-nums`}>{data(ausencia.inicio)}</td>
                  <td className={`${CELULA} whitespace-nowrap tabular-nums`}>{data(ausencia.fim)}</td>
                  <td className={`${CELULA} text-right tabular-nums`}>{ausencia.dias}</td>
                  {temMotivo && <td className={`${CELULA} wrap-anywhere text-suave`}>{ausencia.motivo}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
