import { Link, useParams } from 'react-router'
import { buscarColaborador } from '../api/colaboradores'
import Falha from '../components/Falha'
import SalarioColaborador from '../components/SalarioColaborador'
import ValesColaborador from '../components/ValesColaborador'
import { BOTAO_SECUNDARIO, FOCO } from '../estilos'
import { useBusca } from '../useBusca'

// Salário e vales numa tela própria: o FINANCEIRO não abre o cadastro do colaborador, que é do ADMIN e do RH
export default function ValesDoColaborador() {
  const id = useParams().id!
  const { dados, erro, recarregar } = useBusca(() => buscarColaborador(id), id, true, 'Não foi possível carregar o colaborador.')

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl font-semibold wrap-anywhere">{dados?.nome ?? 'Salário e vales'}</h1>
      <Link to="/colaboradores" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
        Voltar para colaboradores
      </Link>
      {erro ? (
        <Falha mensagem={erro} aoTentar={recarregar} />
      ) : !dados ? (
        <p role="status">Carregando…</p>
      ) : (
        <>
          <SalarioColaborador pessoa={dados} />
          <ValesColaborador colaboradorId={id} />
        </>
      )}
    </div>
  )
}
