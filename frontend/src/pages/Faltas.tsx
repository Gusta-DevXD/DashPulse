import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ApiError } from '../api/api'
import { listarFaltas, type Falta } from '../api/faltas'
import Aviso from '../components/Aviso'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { data } from '../formato'
import { BOTAO, CABECALHO, CAMPO, CELULA, ETIQUETA, FOCO, TABELA } from '../estilos'

// Situação vinda do endereço; valor estranho vira "todas"
const SITUACOES = { true: 'Justificadas', false: 'Injustificadas' }
const situacaoDe = (valor: string | null): '' | 'true' | 'false' => (valor === 'true' || valor === 'false' ? valor : '')

type Resultado = { chave: string; erro?: string; faltas?: Falta[] }

// Faltas dos colaboradores. O GESTOR consulta sem o motivo e sem alterar
export default function Faltas({ podeAlterar }: { podeAlterar: boolean }) {
  // Aviso deixado pelo formulário ("Falta criada.")
  const aviso: string | undefined = useLocation().state?.aviso
  const [endereco, setEndereco] = useSearchParams()
  const situacao = situacaoDe(endereco.get('justificada'))
  const [tentativa, setTentativa] = useState(0)
  const [resultado, setResultado] = useState<Resultado>()

  // Enquanto a chave do resultado não for a do filtro atual, está carregando
  const chave = `${situacao}#${tentativa}`
  const atual = resultado?.chave === chave ? resultado : undefined

  useEffect(() => {
    // Uma resposta antiga, que chegue depois de outro filtro, é descartada
    let vale = true
    listarFaltas(new URLSearchParams(situacao ? { justificada: situacao } : {})).then(
      (faltas) => vale && setResultado({ chave, faltas }),
      (falha) => vale && setResultado({ chave, erro: falha instanceof ApiError ? falha.message : 'Não foi possível carregar as faltas.' }),
    )
    return () => {
      vale = false
    }
  }, [situacao, chave])

  const faltas = atual?.faltas
  // A API não manda o motivo a quem não pode ver (GESTOR): sem ele, a coluna não aparece
  const temMotivo = faltas?.some((f) => f.motivo !== undefined)

  return (
    <>
      <Titulo id="titulo-faltas" titulo="Faltas" subtitulo="Dias em que os colaboradores faltaram. As injustificadas reduzem as férias.">
        {podeAlterar && (
          <Link to="/faltas/nova" className={`${BOTAO} inline-flex items-center ${FOCO}`}>
            Nova falta
          </Link>
        )}
      </Titulo>

      {aviso && <Aviso texto={aviso} />}

      {/* O filtro fica no endereço: o "voltar" do navegador o mantém */}
      <div className="max-w-xs space-y-1.5">
        <label htmlFor="filtro-situacao" className="block font-medium">
          Situação
        </label>
        <select
          id="filtro-situacao"
          value={situacao}
          onChange={(e) => setEndereco(e.target.value ? { justificada: e.target.value } : {})}
          className={`${CAMPO} cursor-pointer ${FOCO}`}
        >
          <option value="">Todas</option>
          {Object.entries(SITUACOES).map(([valor, nome]) => (
            <option key={valor} value={valor}>
              {nome}
            </option>
          ))}
        </select>
      </div>

      {atual?.erro ? (
        <Falha mensagem={atual.erro} aoTentar={() => setTentativa((n) => n + 1)} />
      ) : !faltas ? (
        <p role="status">Carregando…</p>
      ) : faltas.length === 0 ? (
        <p>{situacao ? 'Nenhuma falta com essa situação.' : 'Nenhuma falta registrada.'}</p>
      ) : (
        // Em tela estreita a tabela rola de lado; o tabIndex deixa rolar pelo teclado
        <div role="region" aria-labelledby="titulo-faltas" tabIndex={0} className={`${TABELA} ${FOCO}`}>
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Colaborador
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Data
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Situação
                </th>
                {temMotivo && (
                  <th scope="col" className={`${CELULA} font-medium`}>
                    Motivo
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {faltas.map((falta) => (
                <tr key={falta.id}>
                  <th scope="row" className={`${CELULA} font-medium wrap-anywhere`}>
                    {podeAlterar ? (
                      <Link to={`/faltas/${falta.id}`} className={`text-principal underline underline-offset-4 ${FOCO}`}>
                        {falta.colaboradorNome}
                      </Link>
                    ) : (
                      falta.colaboradorNome
                    )}
                  </th>
                  <td className={`${CELULA} whitespace-nowrap tabular-nums`}>{data(falta.data)}</td>
                  {/* O texto diz a situação: a cor só reforça */}
                  <td className={`${CELULA} whitespace-nowrap`}>
                    <span className={`${ETIQUETA} ${falta.justificada ? 'bg-ok-fraco text-ok' : 'bg-erro/10 text-erro'}`}>
                      {falta.justificada ? 'Justificada' : 'Injustificada'}
                    </span>
                  </td>
                  {temMotivo && <td className={`${CELULA} wrap-anywhere text-suave`}>{falta.motivo}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
