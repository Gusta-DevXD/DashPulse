import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ApiError } from '../api/api'
import { listarCargos } from '../api/cargos'
import { listarColaboradores, type PaginaColaboradores } from '../api/colaboradores'
import Aviso from '../components/Aviso'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { consultaDe, enderecoDe, filtroDe, POR_PAGINA, type Situacao } from '../filtroColaboradores'
import { data } from '../formato'
import { BOTAO, BOTAO_SECUNDARIO, CABECALHO, CARTAO, CELULA, ETIQUETA, FOCO, TABELA } from '../estilos'

const CONTRATOS = { CLT: 'CLT', ESTAGIO: 'Estágio' }

function contagem(total: number) {
  if (total === 0) return 'Nenhum colaborador encontrado.'
  return total === 1 ? '1 colaborador' : `${total} colaboradores`
}

type Resultado = { chave: string; erro?: string; dados?: PaginaColaboradores; cargos?: Map<number, string> }

export default function Colaboradores({ podeAlterar, podeVerVales }: { podeAlterar: boolean; podeVerVales: boolean }) {
  // Aviso deixado pelo formulário ("Colaborador criado.") ou pela importação
  const aviso: string | undefined = useLocation().state?.aviso
  const [endereco, setEndereco] = useSearchParams()
  const filtro = filtroDe(endereco)
  const consulta = String(consultaDe(filtro))
  const [tentativa, setTentativa] = useState(0)
  const [resultado, setResultado] = useState<Resultado>()
  const campoNome = useRef<HTMLInputElement>(null)
  const campoSituacao = useRef<HTMLSelectElement>(null)

  // Enquanto a chave do resultado não for a da busca atual, está carregando
  const chave = `${consulta}#${tentativa}`
  const atual = resultado?.chave === chave ? resultado : undefined

  useEffect(() => {
    // Uma resposta antiga, que chegue depois de outra busca, é descartada
    let vale = true
    Promise.all([listarColaboradores(new URLSearchParams(consulta)), listarCargos()]).then(
      ([dados, cargos]) => vale && setResultado({ chave, dados, cargos: new Map(cargos.map((c) => [c.id, c.nome])) }),
      (falha) =>
        vale && setResultado({ chave, erro: falha instanceof ApiError ? falha.message : 'Não foi possível carregar os colaboradores.' }),
    )
    return () => {
      vale = false
    }
  }, [consulta, chave])

  // Ao voltar ou avançar no navegador, os campos acompanham o endereço
  useEffect(() => {
    campoNome.current!.value = filtro.nome
    campoSituacao.current!.value = filtro.situacao
  }, [filtro.nome, filtro.situacao])

  function buscar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const nome = campoNome.current!.value.trim()
    const situacao = campoSituacao.current!.value as Situacao
    // Uma busca nova começa na primeira página
    setEndereco(enderecoDe({ nome, situacao, pagina: 1 }))
  }

  const { dados, cargos } = atual ?? {}
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / POR_PAGINA)) : 1
  const verPagina = (pagina: number) => ({ search: enderecoDe({ ...filtro, pagina }) })

  return (
    <>
      <Titulo id="titulo-colaboradores" titulo="Colaboradores" subtitulo="Pessoas que trabalham ou já trabalharam na empresa.">
        {podeAlterar && (
          <div className="flex flex-wrap gap-3">
            <Link to="/colaboradores/importar" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Importar planilha
            </Link>
            <Link to="/colaboradores/novo" className={`${BOTAO} inline-flex items-center ${FOCO}`}>
              Novo colaborador
            </Link>
          </div>
        )}
      </Titulo>

      {aviso && <Aviso texto={aviso} />}

      <form role="search" onSubmit={buscar} className={`${CARTAO} flex flex-wrap items-end gap-3 p-4`}>
        <div className="min-w-48 flex-1">
          <Campo id="nome" rotulo="Nome">
            {(a) => <input {...a} ref={campoNome} type="search" maxLength={100} defaultValue={filtro.nome} />}
          </Campo>
        </div>
        <div>
          <Campo id="situacao" rotulo="Situação">
            {(a) => (
              <select {...a} ref={campoSituacao} defaultValue={filtro.situacao}>
                <option value="ativos">Ativos</option>
                <option value="inativos">Inativos</option>
                <option value="todos">Todos</option>
              </select>
            )}
          </Campo>
        </div>
        <button type="submit" className={`${BOTAO} ${FOCO}`}>
          Buscar
        </button>
      </form>

      {/* Fica sempre na página, para o leitor de tela anunciar o resultado de cada busca */}
      <p role="status" className="text-suave">
        {!atual ? 'Carregando…' : dados && contagem(dados.total)}
      </p>

      {atual?.erro && <Falha mensagem={atual.erro} aoTentar={() => setTentativa(tentativa + 1)} />}

      {dados && dados.itens.length > 0 && (
        <div
          role="region"
          aria-labelledby="titulo-colaboradores"
          tabIndex={0}
          className={`${TABELA} ${FOCO}`}
        >
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={`${CELULA} font-medium`}>Nome</th>
                <th scope="col" className={`${CELULA} hidden font-medium sm:table-cell`}>Cargo</th>
                <th scope="col" className={`${CELULA} hidden font-medium sm:table-cell`}>Contrato</th>
                <th scope="col" className={`${CELULA} hidden font-medium sm:table-cell`}>Admissão</th>
                {filtro.situacao === 'todos' && <th scope="col" className={`${CELULA} font-medium`}>Situação</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {dados.itens.map((pessoa) => (
                <tr key={pessoa.id}>
                  <th scope="row" className={`${CELULA} font-medium wrap-anywhere`}>
                    {/* O FINANCEIRO não abre o cadastro: o nome leva ao salário e aos vales */}
                    {podeAlterar || podeVerVales ? (
                      <Link to={`/colaboradores/${pessoa.id}${podeAlterar ? '' : '/vales'}`} className={`text-principal underline underline-offset-4 ${FOCO}`}>
                        {pessoa.nome}
                      </Link>
                    ) : (
                      pessoa.nome
                    )}
                    {/* No celular, cargo, contrato e admissão vêm abaixo do nome */}
                    <span className="block text-sm font-normal text-suave sm:hidden">
                      {cargos?.get(pessoa.cargoId)}, {CONTRATOS[pessoa.tipoContrato]}, desde {data(pessoa.dataAdmissao)}
                    </span>
                  </th>
                  <td className={`${CELULA} hidden sm:table-cell`}>{cargos?.get(pessoa.cargoId)}</td>
                  <td className={`${CELULA} hidden sm:table-cell`}>{CONTRATOS[pessoa.tipoContrato]}</td>
                  <td className={`${CELULA} hidden tabular-nums sm:table-cell`}>{data(pessoa.dataAdmissao)}</td>
                  {filtro.situacao === 'todos' && (
                    <td className={CELULA}>
                      <span className={`${ETIQUETA} ${pessoa.ativo ? 'bg-ok-fraco text-ok' : 'bg-linha text-suave'}`}>
                        {pessoa.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Também aparece numa página além da última, para dar como voltar */}
      {dados && (paginas > 1 || filtro.pagina > 1) && (
        <nav aria-label="Páginas" className="flex flex-wrap items-center gap-3">
          {filtro.pagina > 1 && (
            <Link to={verPagina(Math.min(filtro.pagina - 1, paginas))} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Anterior
            </Link>
          )}
          <span>
            Página {filtro.pagina} de {paginas}
          </span>
          {filtro.pagina < paginas && (
            <Link to={verPagina(filtro.pagina + 1)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Próxima
            </Link>
          )}
        </nav>
      )}
    </>
  )
}
