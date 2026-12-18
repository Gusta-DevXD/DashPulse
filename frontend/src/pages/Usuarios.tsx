import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ApiError } from '../api/api'
import { listarUsuarios } from '../api/usuarios'
import Aviso from '../components/Aviso'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { BOTAO, BOTAO_SECUNDARIO, CABECALHO, CELULA, ETIQUETA, FOCO, TABELA } from '../estilos'
import { NOMES_PERFIS } from '../paginas'
import { situacaoDe } from '../usuarioForm'

const POR_PAGINA = 20
const CORES = { Ativo: 'bg-ok-fraco text-ok', 'Convite pendente': 'bg-principal-fraca text-principal', Inativo: 'bg-linha text-suave' }

type Resultado = { chave: string; erro?: string; dados?: Awaited<ReturnType<typeof listarUsuarios>> }

export default function Usuarios() {
  // Aviso deixado pelo formulário
  const aviso: string | undefined = useLocation().state?.aviso
  const [endereco] = useSearchParams()
  // Valor estranho no endereço cai na primeira página
  const numero = Number(endereco.get('pagina'))
  const pagina = Number.isInteger(numero) && numero >= 1 && numero <= 1_000_000 ? numero : 1
  const [tentativa, setTentativa] = useState(0)
  const [resultado, setResultado] = useState<Resultado>()

  // Enquanto a chave do resultado não for a da busca atual, está carregando
  const chave = `${pagina}#${tentativa}`
  const atual = resultado?.chave === chave ? resultado : undefined

  useEffect(() => {
    let vale = true
    listarUsuarios(pagina, POR_PAGINA).then(
      (dados) => vale && setResultado({ chave, dados }),
      (falha) => vale && setResultado({ chave, erro: falha instanceof ApiError ? falha.message : 'Não foi possível carregar os usuários.' }),
    )
    return () => {
      vale = false
    }
  }, [pagina, chave])

  const dados = atual?.dados
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / POR_PAGINA)) : 1

  return (
    <>
      <Titulo id="titulo-usuarios" titulo="Usuários" subtitulo="Quem pode entrar no sistema e com qual perfil.">
        <Link to="/usuarios/novo" className={`${BOTAO} inline-flex items-center ${FOCO}`}>
          Novo usuário
        </Link>
      </Titulo>

      {aviso && <Aviso texto={aviso} />}

      <p role="status" className="text-suave">
        {!atual ? 'Carregando…' : dados && (dados.total === 1 ? '1 usuário' : `${dados.total} usuários`)}
      </p>

      {atual?.erro && <Falha mensagem={atual.erro} aoTentar={() => setTentativa(tentativa + 1)} />}

      {dados && dados.itens.length > 0 && (
        <div role="region" aria-labelledby="titulo-usuarios" tabIndex={0} className={`${TABELA} ${FOCO}`}>
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={`${CELULA} font-medium`}>E-mail</th>
                <th scope="col" className={`${CELULA} hidden font-medium sm:table-cell`}>Perfil</th>
                <th scope="col" className={`${CELULA} hidden font-medium sm:table-cell`}>Colaborador</th>
                <th scope="col" className={`${CELULA} font-medium`}>Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {dados.itens.map((usuario) => {
                const situacao = situacaoDe(usuario)
                return (
                  <tr key={usuario.id}>
                    <th scope="row" className={`${CELULA} font-medium wrap-anywhere`}>
                      <Link to={`/usuarios/${usuario.id}`} className={`text-principal underline underline-offset-4 ${FOCO}`}>
                        {usuario.email}
                      </Link>
                      {/* No celular, o perfil vem abaixo do e-mail */}
                      <span className="block text-sm font-normal text-suave sm:hidden">{NOMES_PERFIS[usuario.perfil]}</span>
                    </th>
                    <td className={`${CELULA} hidden sm:table-cell`}>{NOMES_PERFIS[usuario.perfil]}</td>
                    <td className={`${CELULA} hidden sm:table-cell`}>{usuario.colaborador?.nome ?? '—'}</td>
                    <td className={CELULA}>
                      <span className={`${ETIQUETA} ${CORES[situacao]}`}>{situacao}</span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {dados && (paginas > 1 || pagina > 1) && (
        <nav aria-label="Páginas" className="flex flex-wrap items-center gap-3">
          {pagina > 1 && (
            <Link to={{ search: `?pagina=${Math.min(pagina - 1, paginas)}` }} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Anterior
            </Link>
          )}
          <span>
            Página {pagina} de {paginas}
          </span>
          {pagina < paginas && (
            <Link to={{ search: `?pagina=${pagina + 1}` }} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Próxima
            </Link>
          )}
        </nav>
      )}
    </>
  )
}
