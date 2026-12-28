import { useEffect, useState } from 'react'
import { ApiError } from '../api/api'
import { listarAcessos, type Acesso } from '../api/usuarios'
import { BOTAO_SECUNDARIO, CABECALHO, CELULA, ERRO, FOCO, TABELA } from '../estilos'
import { dataHora } from '../formato'

const ACOES: Record<Acesso['acao'], string> = {
  LOGIN: 'Entrou',
  LOGIN_FALHOU: 'Falha ao entrar',
  LOGOUT: 'Saiu',
  TOKEN_REUTILIZADO: 'Sessão encerrada por segurança',
}
const MOTIVOS: Record<string, string> = { SENHA: 'senha errada', INATIVO: 'usuário inativo', CODIGO: 'código errado' }

type Resultado = { pagina: number; erro?: string; dados?: Awaited<ReturnType<typeof listarAcessos>> }

// Histórico de acessos de um usuário (RF06), do mais novo para o mais antigo
export default function Acessos({ id }: { id: string }) {
  const [pagina, setPagina] = useState(1)
  const [resultado, setResultado] = useState<Resultado>()

  useEffect(() => {
    let vale = true
    listarAcessos(id, pagina).then(
      (dados) => vale && setResultado({ pagina, dados }),
      (falha) => vale && setResultado({ pagina, erro: falha instanceof ApiError ? falha.message : 'Não foi possível carregar o histórico.' }),
    )
    return () => {
      vale = false
    }
  }, [id, pagina])

  const atual = resultado?.pagina === pagina ? resultado : undefined
  const dados = atual?.dados
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / dados.porPagina)) : 1

  return (
    <section aria-labelledby="titulo-acessos" className="space-y-3 border-t border-linha pt-6">
      <h2 id="titulo-acessos" className="text-xl font-semibold">
        Histórico de acessos
      </h2>

      <p role="status" className="text-suave empty:hidden">
        {!atual ? 'Carregando…' : dados?.total === 0 && 'Nenhum acesso registrado.'}
      </p>
      {atual?.erro && (
        <p role="alert" className={ERRO}>
          {atual.erro}
        </p>
      )}

      {dados && dados.itens.length > 0 && (
        <div role="region" aria-labelledby="titulo-acessos" tabIndex={0} className={`${TABELA} ${FOCO}`}>
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={`${CELULA} font-medium`}>Quando</th>
                <th scope="col" className={`${CELULA} font-medium`}>O que aconteceu</th>
                <th scope="col" className={`${CELULA} hidden font-medium sm:table-cell`}>IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {dados.itens.map((acesso, i) => (
                <tr key={i}>
                  <td className={`${CELULA} tabular-nums`}>{dataHora(acesso.criadoEm)}</td>
                  <td className={CELULA}>
                    {ACOES[acesso.acao]}
                    {acesso.motivo && MOTIVOS[acesso.motivo] ? ` (${MOTIVOS[acesso.motivo]})` : ''}
                  </td>
                  <td className={`${CELULA} hidden sm:table-cell`}>{acesso.ip ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(paginas > 1 || pagina > 1) && (
        <nav aria-label="Páginas do histórico" className="flex flex-wrap items-center gap-3">
          {pagina > 1 && (
            <button type="button" onClick={() => setPagina(pagina - 1)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Mais recentes
            </button>
          )}
          <span>
            Página {pagina} de {paginas}
          </span>
          {pagina < paginas && (
            <button type="button" onClick={() => setPagina(pagina + 1)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Mais antigos
            </button>
          )}
        </nav>
      )}
    </section>
  )
}
