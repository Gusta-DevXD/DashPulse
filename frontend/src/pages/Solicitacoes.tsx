import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { listarSolicitacoes, NOMES_STATUS, type StatusSolicitacao } from '../api/solicitacoes'
import Aviso from '../components/Aviso'
import Falha from '../components/Falha'
import RespostaSolicitacao from '../components/RespostaSolicitacao'
import ResumoSolicitacao from '../components/ResumoSolicitacao'
import Titulo from '../components/Titulo'
import { CAMPO, CARTAO, FOCO } from '../estilos'
import { textoDeDias } from '../solicitacaoForm'
import { useBusca } from '../useBusca'

// Status vindo do endereço; valor estranho vira "todas"
const statusDe = (valor: string | null): StatusSolicitacao | '' => (valor && Object.hasOwn(NOMES_STATUS, valor) ? (valor as StatusSolicitacao) : '')

// Os pedidos de férias e os atestados da equipe (RF43), só para ADMIN e RH
export default function Solicitacoes() {
  const [endereco, setEndereco] = useSearchParams()
  const status = statusDe(endereco.get('status'))
  // "vez" recria o aviso a cada resposta, para ele receber o foco de novo
  const [aviso, setAviso] = useState({ texto: '', vez: 0 })
  const { dados, erro, recarregar } = useBusca(() => listarSolicitacoes(status), status, true, 'Não foi possível carregar as solicitações.')

  function aoResponder(texto: string) {
    setAviso(({ vez }) => ({ texto, vez: vez + 1 }))
    recarregar()
  }

  return (
    <>
      <Titulo titulo="Solicitações" subtitulo="Pedidos de férias e atestados dos colaboradores. Aprovar já faz o lançamento." />

      {aviso.texto && <Aviso key={aviso.vez} texto={aviso.texto} />}

      {/* O filtro fica no endereço: o "voltar" do navegador o mantém */}
      <div className="max-w-xs space-y-1.5">
        <label htmlFor="filtro-status" className="block font-medium">
          Situação
        </label>
        <select
          id="filtro-status"
          value={status}
          onChange={(e) => setEndereco(e.target.value ? { status: e.target.value } : {})}
          className={`${CAMPO} cursor-pointer ${FOCO}`}
        >
          <option value="">Todas</option>
          {Object.entries(NOMES_STATUS).map(([valor, nome]) => (
            <option key={valor} value={valor}>
              {nome}
            </option>
          ))}
        </select>
      </div>

      {erro ? (
        <Falha mensagem={erro} aoTentar={recarregar} />
      ) : !dados ? (
        <p role="status">Carregando…</p>
      ) : dados.length === 0 ? (
        <p>{status ? 'Nenhuma solicitação nessa situação.' : 'Nenhuma solicitação registrada.'}</p>
      ) : (
        <ul className={`divide-y divide-linha ${CARTAO}`}>
          {dados.map((s) => (
            <ResumoSolicitacao key={s.id} solicitacao={s} titulo={s.colaboradorNome} respondidaPor={s.respondidaPor}>
              {s.saldo !== null && <p className="text-sm tabular-nums">Saldo no início das férias: {textoDeDias(s.saldo)}</p>}
              {/* Os avisos não impedem a aprovação: a decisão é do RH */}
              {s.avisos.length > 0 && (
                <ul aria-label="Pontos de atenção" className="list-disc space-y-1 pl-5 text-sm text-erro">
                  {s.avisos.map((texto) => (
                    <li key={texto}>{texto}</li>
                  ))}
                </ul>
              )}
              {s.status === 'ABERTA' &&
                (s.propria ? (
                  <p className="text-sm">Esta solicitação é sua: outra pessoa do RH ou da administração precisa responder.</p>
                ) : (
                  <RespostaSolicitacao solicitacao={s} aoResponder={aoResponder} />
                ))}
            </ResumoSolicitacao>
          ))}
        </ul>
      )}
    </>
  )
}
