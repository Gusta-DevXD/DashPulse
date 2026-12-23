import { Link, useLocation } from 'react-router'
import { listarTiposVale } from '../api/vales'
import Aviso from '../components/Aviso'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { BOTAO, CABECALHO, CELULA, ETIQUETA, FOCO, TABELA } from '../estilos'
import { dinheiro } from '../formato'
import { useBusca } from '../useBusca'
import { BASES } from '../valeForm'

// Todos que abrem esta tela também alteram, igual às rotas da API
export default function TiposVale() {
  // Aviso deixado pelo formulário ("Tipo de vale criado.")
  const aviso: string | undefined = useLocation().state?.aviso
  const { dados: tipos, erro, recarregar } = useBusca(listarTiposVale, 'tipos', true, 'Não foi possível carregar os tipos de vale.')

  return (
    <>
      <Titulo id="titulo-tipos-vale" titulo="Tipos de vale" subtitulo="Os benefícios que a empresa paga, como transporte e refeição.">
        <Link to="/tipos-vale/novo" className={`${BOTAO} inline-flex items-center ${FOCO}`}>
          Novo tipo
        </Link>
      </Titulo>

      {aviso && <Aviso texto={aviso} />}

      {erro ? (
        <Falha mensagem={erro} aoTentar={recarregar} />
      ) : !tipos ? (
        <p role="status">Carregando…</p>
      ) : tipos.length === 0 ? (
        <p>Nenhum tipo de vale cadastrado.</p>
      ) : (
        <div role="region" aria-labelledby="titulo-tipos-vale" tabIndex={0} className={`${TABELA} ${FOCO}`}>
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={`${CELULA} font-medium`}>Vale</th>
                <th scope="col" className={`${CELULA} font-medium`}>Valor padrão</th>
                <th scope="col" className={`${CELULA} font-medium`}>Faltas</th>
                <th scope="col" className={`${CELULA} font-medium`}>Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {tipos.map((tipo) => (
                <tr key={tipo.id}>
                  <th scope="row" className={`${CELULA} font-medium wrap-anywhere`}>
                    <Link to={`/tipos-vale/${tipo.id}`} className={`text-principal underline underline-offset-4 ${FOCO}`}>
                      {tipo.nome}
                    </Link>
                  </th>
                  <td className={`${CELULA} whitespace-nowrap tabular-nums`}>
                    {dinheiro(tipo.valorPadrao)} {BASES[tipo.base]}
                  </td>
                  {/* No valor por mês a falta nunca desconta */}
                  <td className={CELULA}>{tipo.base === 'DIARIO' && tipo.descontaFaltas ? 'Descontam' : 'Não descontam'}</td>
                  <td className={CELULA}>
                    <span className={`${ETIQUETA} ${tipo.ativo ? 'bg-ok-fraco text-ok' : 'bg-linha text-suave'}`}>{tipo.ativo ? 'Ativo' : 'Inativo'}</span>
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
