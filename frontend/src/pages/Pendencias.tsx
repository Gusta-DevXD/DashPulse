import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '../api/api'
import { listarPendencias, NOMES_PENDENCIAS, type Pendencia, type TipoPendencia } from '../api/pendencias'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { data } from '../formato'
import { CABECALHO, CAMPO, CELULA, ETIQUETA, FOCO, TABELA } from '../estilos'

// Prazos oferecidos; o escolhido fica no endereço. Valor estranho vira 60
const PRAZOS = [30, 60, 90]
const prazoDe = (valor: string | null) => (PRAZOS.includes(Number(valor)) ? Number(valor) : 60)

type Resultado = { chave: string; erro?: string; pendencias?: Pendencia[] }

// "vence hoje", "vence em 3 dias", "venceu há 2 dias"
function quando(dias: number) {
  if (dias === 0) return 'vence hoje'
  if (dias > 0) return `vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`
  return `venceu há ${-dias} ${dias === -1 ? 'dia' : 'dias'}`
}

// Vencimentos de exames, experiência, férias e estágio dos colaboradores ativos.
// Só ADMIN e RH abrem o cadastro do colaborador
export default function Pendencias({ podeAbrirColaborador }: { podeAbrirColaborador: boolean }) {
  const [endereco, setEndereco] = useSearchParams()
  const prazo = prazoDe(endereco.get('dias'))
  // O tipo só filtra o que já chegou: não precisa ir à API
  const [tipo, setTipo] = useState<TipoPendencia | ''>('')
  const [tentativa, setTentativa] = useState(0)
  const [resultado, setResultado] = useState<Resultado>()

  // Enquanto a chave do resultado não for a do prazo atual, está carregando
  const chave = `${prazo}#${tentativa}`
  const atual = resultado?.chave === chave ? resultado : undefined

  useEffect(() => {
    // Uma resposta antiga, que chegue depois de outro prazo, é descartada
    let vale = true
    listarPendencias(prazo).then(
      (pendencias) => vale && setResultado({ chave, pendencias }),
      (falha) =>
        vale && setResultado({ chave, erro: falha instanceof ApiError ? falha.message : 'Não foi possível carregar as pendências.' }),
    )
    return () => {
      vale = false
    }
  }, [prazo, chave])

  const pendencias = atual?.pendencias?.filter((p) => !tipo || p.tipo === tipo)

  return (
    <>
      <Titulo id="titulo-pendencias" titulo="Pendências" subtitulo="O que vence ou já venceu: exames, experiência, férias e estágio." />

      <div className="flex flex-wrap gap-4">
        <div className="w-full max-w-xs space-y-1.5">
          <label htmlFor="filtro-prazo" className="block font-medium">
            Vencendo em até
          </label>
          <select
            id="filtro-prazo"
            value={prazo}
            onChange={(e) => setEndereco({ dias: e.target.value })}
            className={`${CAMPO} cursor-pointer ${FOCO}`}
          >
            {PRAZOS.map((dias) => (
              <option key={dias} value={dias}>
                {dias} dias
              </option>
            ))}
          </select>
        </div>
        <div className="w-full max-w-xs space-y-1.5">
          <label htmlFor="filtro-tipo" className="block font-medium">
            Tipo
          </label>
          <select
            id="filtro-tipo"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as TipoPendencia | '')}
            className={`${CAMPO} cursor-pointer ${FOCO}`}
          >
            <option value="">Todos</option>
            {/* Exames só chegam para ADMIN e RH, os mesmos que abrem o colaborador */}
            {Object.entries(NOMES_PENDENCIAS)
              .filter(([valor]) => podeAbrirColaborador || valor !== 'EXAME')
              .map(([valor, nome]) => (
              <option key={valor} value={valor}>
                {nome}
              </option>
            ))}
          </select>
        </div>
      </div>

      {atual?.erro ? (
        <Falha mensagem={atual.erro} aoTentar={() => setTentativa((n) => n + 1)} />
      ) : !pendencias ? (
        <p role="status">Carregando…</p>
      ) : pendencias.length === 0 ? (
        <p>Nenhuma pendência nesse prazo.</p>
      ) : (
        // Em tela estreita a tabela rola de lado; o tabIndex deixa rolar pelo teclado
        <div role="region" aria-labelledby="titulo-pendencias" tabIndex={0} className={`${TABELA} ${FOCO}`}>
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
                  O que fazer
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Vencimento
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Situação
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {pendencias.map((p) => (
                <tr key={`${p.colaboradorId}-${p.tipo}-${p.vencimento}`}>
                  <th scope="row" className={`${CELULA} font-medium wrap-anywhere`}>
                    {podeAbrirColaborador ? (
                      <Link to={`/colaboradores/${p.colaboradorId}`} className={`text-principal underline underline-offset-4 ${FOCO}`}>
                        {p.colaboradorNome}
                      </Link>
                    ) : (
                      p.colaboradorNome
                    )}
                  </th>
                  <td className={CELULA}>{NOMES_PENDENCIAS[p.tipo]}</td>
                  <td className={CELULA}>{p.descricao}</td>
                  <td className={`${CELULA} whitespace-nowrap tabular-nums`}>{data(p.vencimento)}</td>
                  {/* O texto diz a situação: a cor só reforça */}
                  <td className={`${CELULA} whitespace-nowrap`}>
                    <span className={`${ETIQUETA} ${p.situacao === 'VENCIDO' ? 'bg-erro/10 text-erro' : 'bg-texto/5 text-suave'}`}>
                      {quando(p.dias)}
                    </span>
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
