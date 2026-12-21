import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ApiError } from '../api/api'
import { listarExames, NOMES_STATUS, NOMES_TIPOS, type Exame, type StatusExame } from '../api/exames'
import Aviso from '../components/Aviso'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { data } from '../formato'
import { BOTAO, CABECALHO, CAMPO, CELULA, ETIQUETA, FOCO, TABELA } from '../estilos'

// Cor de cada status. O texto diz o status: a cor só reforça
const CORES: Record<StatusExame, string> = {
  VENCIDO: 'bg-erro/10 text-erro',
  REALIZADO: 'bg-ok-fraco text-ok',
  PENDENTE: 'bg-texto/5 text-suave',
}

// Status vindo do endereço; valor estranho vira "todos"
const statusDe = (valor: string | null): StatusExame | '' => (valor && valor in NOMES_STATUS ? (valor as StatusExame) : '')

type Resultado = { chave: string; erro?: string; exames?: Exame[] }

// Lista de exames e ASO, só para ADMIN e RH (dado de saúde)
export default function Exames() {
  // Aviso deixado pelo formulário ("Exame criado.")
  const aviso: string | undefined = useLocation().state?.aviso
  const [endereco, setEndereco] = useSearchParams()
  const status = statusDe(endereco.get('status'))
  const [tentativa, setTentativa] = useState(0)
  const [resultado, setResultado] = useState<Resultado>()

  // Enquanto a chave do resultado não for a do filtro atual, está carregando
  const chave = `${status}#${tentativa}`
  const atual = resultado?.chave === chave ? resultado : undefined

  useEffect(() => {
    // Uma resposta antiga, que chegue depois de outro filtro, é descartada
    let vale = true
    listarExames(new URLSearchParams(status ? { status } : {})).then(
      (exames) => vale && setResultado({ chave, exames }),
      (falha) => vale && setResultado({ chave, erro: falha instanceof ApiError ? falha.message : 'Não foi possível carregar os exames.' }),
    )
    return () => {
      vale = false
    }
  }, [status, chave])

  const exames = atual?.exames

  return (
    <>
      <Titulo id="titulo-exames" titulo="Exames e ASO" subtitulo="Exames ocupacionais dos colaboradores.">
        <Link to="/exames/novo" className={`${BOTAO} inline-flex items-center ${FOCO}`}>
          Novo exame
        </Link>
      </Titulo>

      {aviso && <Aviso texto={aviso} />}

      {/* O filtro fica no endereço: o "voltar" do navegador o mantém */}
      <div className="max-w-xs space-y-1.5">
        <label htmlFor="filtro-status" className="block font-medium">
          Status
        </label>
        <select
          id="filtro-status"
          value={status}
          onChange={(e) => setEndereco(e.target.value ? { status: e.target.value } : {})}
          className={`${CAMPO} cursor-pointer ${FOCO}`}
        >
          <option value="">Todos</option>
          {Object.entries(NOMES_STATUS).map(([valor, nome]) => (
            <option key={valor} value={valor}>
              {nome}
            </option>
          ))}
        </select>
      </div>

      {atual?.erro ? (
        <Falha mensagem={atual.erro} aoTentar={() => setTentativa((n) => n + 1)} />
      ) : !exames ? (
        <p role="status">Carregando…</p>
      ) : exames.length === 0 ? (
        <p>{status ? 'Nenhum exame com esse status.' : 'Nenhum exame cadastrado.'}</p>
      ) : (
        // Em tela estreita a tabela rola de lado; o tabIndex deixa rolar pelo teclado
        <div role="region" aria-labelledby="titulo-exames" tabIndex={0} className={`${TABELA} ${FOCO}`}>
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
                  Realização
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Vencimento
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {exames.map((exame) => (
                <tr key={exame.id}>
                  <th scope="row" className={`${CELULA} font-medium`}>
                    <Link to={`/exames/${exame.id}`} className={`text-principal underline underline-offset-4 wrap-anywhere ${FOCO}`}>
                      {exame.colaboradorNome}
                    </Link>
                  </th>
                  <td className={CELULA}>{NOMES_TIPOS[exame.tipo]}</td>
                  {/* Data que falta aparece como traço, com texto para o leitor de tela */}
                  <td className={`${CELULA} whitespace-nowrap tabular-nums`}>{dataOuTraco(exame.dataRealizacao)}</td>
                  <td className={`${CELULA} whitespace-nowrap tabular-nums`}>{dataOuTraco(exame.dataVencimento)}</td>
                  <td className={CELULA}>
                    <span className={`${ETIQUETA} ${CORES[exame.status]}`}>{NOMES_STATUS[exame.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function dataOuTraco(valor: string | null) {
  if (valor) return data(valor)
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">Sem data</span>
    </>
  )
}
