import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ApiError } from '../api/api'
import { cancelarSolicitacao, listarMinhasSolicitacoes, marcarSolicitacoesVistas, type MinhaSolicitacao } from '../api/solicitacoes'
import Aviso from '../components/Aviso'
import Confirmacao from '../components/Confirmacao'
import Falha from '../components/Falha'
import ResumoSolicitacao from '../components/ResumoSolicitacao'
import Titulo from '../components/Titulo'
import { BOTAO, BOTAO_SECUNDARIO, CARTAO, ERRO, FOCO } from '../estilos'
import { useBusca } from '../useBusca'

// Os pedidos de férias e os atestados de quem está logado (RF43): acompanhar e cancelar
export default function MinhasSolicitacoes() {
  // Aviso deixado pelo formulário ("Pedido enviado."), trocado quando algo é cancelado aqui
  const avisoDoFormulario: string | undefined = useLocation().state?.aviso
  const [cancelada, setCancelada] = useState<MinhaSolicitacao>() // a última cancelada aqui
  const [erroAoCancelar, setErroAoCancelar] = useState<{ id: number; texto: string }>()
  const [enviando, setEnviando] = useState(false)
  const { dados, erro, definitivo, recarregar } = useBusca(
    listarMinhasSolicitacoes, 'minhas-solicitacoes', true, 'Não foi possível carregar as suas solicitações.',
  )

  // Abrir a tela é ver as respostas: o aviso some do Início. A etiqueta "Resposta nova" fica até a próxima visita.
  // Se falhar, não atrapalha: o aviso só continua no Início
  const temNova = dados?.some((s) => s.nova)
  useEffect(() => {
    if (temNova) marcarSolicitacoesVistas().catch(() => {})
  }, [temNova])

  async function cancelar({ id }: MinhaSolicitacao) {
    if (enviando) return
    setEnviando(true)
    setErroAoCancelar(undefined)
    try {
      setCancelada(await cancelarSolicitacao(id))
      recarregar()
    } catch (falha) {
      setErroAoCancelar({ id, texto: falha instanceof ApiError ? falha.message : 'Não foi possível cancelar. Tente novamente.' })
    } finally {
      setEnviando(false)
    }
  }

  const aviso = cancelada ? (cancelada.tipo === 'ATESTADO' ? 'Envio do atestado cancelado.' : 'Pedido cancelado.') : avisoDoFormulario

  return (
    <>
      <Titulo titulo="Minhas solicitações" subtitulo="Peça férias, envie atestados e acompanhe a resposta do RH.">
        {/* Sem colaborador ligado não há o que pedir: a mensagem da API explica */}
        {dados && (
          <div className="flex flex-wrap gap-3">
            <Link to="/minhas-solicitacoes/nova" className={`${BOTAO} inline-flex items-center ${FOCO}`}>
              Pedir férias
            </Link>
            <Link to="/minhas-solicitacoes/atestado" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Enviar atestado
            </Link>
          </div>
        )}
      </Titulo>

      {/* A key recria o aviso a cada cancelamento, para ele receber o foco de novo */}
      {aviso && <Aviso key={cancelada?.id} texto={aviso} />}

      {erro ? (
        <Falha mensagem={erro} aoTentar={definitivo ? undefined : recarregar} />
      ) : !dados ? (
        <p role="status">Carregando…</p>
      ) : dados.length === 0 ? (
        <p>Você ainda não fez nenhuma solicitação.</p>
      ) : (
        <ul className={`divide-y divide-linha ${CARTAO}`}>
          {dados.map((s) => (
            <ResumoSolicitacao key={s.id} solicitacao={s} etiqueta={s.nova ? 'Resposta nova' : undefined}>
              {s.status === 'ABERTA' && (
                <Confirmacao
                  botao={s.tipo === 'ATESTADO' ? 'Cancelar envio' : 'Cancelar pedido'}
                  pergunta={s.tipo === 'ATESTADO' ? 'Cancelar o envio deste atestado?' : 'Cancelar este pedido de férias?'}
                  sim="Sim, cancelar"
                  nao="Não, manter"
                  enviando={enviando}
                  aoConfirmar={() => cancelar(s)}
                  className={BOTAO_SECUNDARIO}
                />
              )}
              {erroAoCancelar?.id === s.id && (
                <p role="alert" className={ERRO}>
                  {erroAoCancelar.texto}
                </p>
              )}
            </ResumoSolicitacao>
          ))}
        </ul>
      )}
    </>
  )
}
