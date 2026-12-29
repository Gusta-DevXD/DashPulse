import type { ReactNode } from 'react'
import { NOMES_LANCAMENTO, NOMES_STATUS, NOMES_TIPO, type MinhaSolicitacao, type SolicitacaoDaEquipe, type StatusSolicitacao } from '../api/solicitacoes'
import { ETIQUETA } from '../estilos'
import { dataHora } from '../formato'
import { textoDeDias, textoDoPeriodo } from '../solicitacaoForm'
import ArquivoSolicitacao from './ArquivoSolicitacao'

// O texto diz a situação: a cor só reforça
const CORES: Record<StatusSolicitacao, string> = {
  ABERTA: 'bg-principal-fraca text-texto',
  APROVADA: 'bg-ok-fraco text-ok',
  RECUSADA: 'bg-erro/10 text-erro',
  CANCELADA: 'bg-texto/5 text-suave',
}

type Props = {
  solicitacao: MinhaSolicitacao | SolicitacaoDaEquipe
  titulo?: string // de quem é o pedido, na lista da equipe
  respondidaPor?: string | null
  etiqueta?: string // ao lado do status, como "Resposta nova"
  children?: ReactNode // o que muda entre as telas: saldo, avisos e botões
}

// Um pedido de férias ou um atestado, igual em "Minhas solicitações" e em "Solicitações"
export default function ResumoSolicitacao({ solicitacao: s, titulo, respondidaPor, etiqueta, children }: Props) {
  const periodo = textoDoPeriodo(s)
  return (
    // Lista em vez de tabela: cabe em 360 px sem rolar de lado
    <li className="space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 wrap-anywhere">
          <h2 className="font-medium tabular-nums">{titulo ?? periodo}</h2>
          <p className="text-sm text-suave tabular-nums">
            {titulo && `${periodo} · `}
            {textoDeDias(s.dias)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={`${ETIQUETA} border border-borda`}>{NOMES_TIPO[s.tipo]}</span>
          {etiqueta && <span className={`${ETIQUETA} bg-principal text-sobre-principal`}>{etiqueta}</span>}
          <span className={`${ETIQUETA} ${CORES[s.status]}`}>{NOMES_STATUS[s.status]}</span>
        </div>
      </div>
      {/* whitespace-pre-line: mantém as quebras de linha que a pessoa digitou */}
      {s.observacao && <p className="text-sm whitespace-pre-line wrap-anywhere">Observação: {s.observacao}</p>}
      {s.arquivo && <ArquivoSolicitacao id={s.id} {...s.arquivo} />}
      {s.lancamento && <p className="text-sm">Lançado como: {NOMES_LANCAMENTO[s.lancamento].toLowerCase()}</p>}
      {s.motivoRecusa && <p className="text-sm whitespace-pre-line wrap-anywhere">Motivo da recusa: {s.motivoRecusa}</p>}
      <p className="text-sm text-suave tabular-nums wrap-anywhere">
        {s.tipo === 'ATESTADO' ? 'Enviado' : 'Pedido'} em {dataHora(s.criadaEm)}
        {s.respondidaEm && ` · Respondido em ${dataHora(s.respondidaEm)}${respondidaPor ? ` por ${respondidaPor}` : ''}`}
      </p>
      {children}
    </li>
  )
}
