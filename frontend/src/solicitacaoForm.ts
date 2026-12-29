import type { DadosPedido, MinhaSolicitacao, SolicitacaoDaEquipe } from './api/solicitacoes'
import { data } from './formato'

// O que está no formulário. As datas vêm do <input type="date">, já em AAAA-MM-DD
export type CamposPedido = { inicio: string; fim: string; observacao: string }
export type ErrosPedido = Partial<Record<keyof CamposPedido, string>>

export const PEDIDO_VAZIO: CamposPedido = { inicio: '', fim: '', observacao: '' }

const MAXIMO = 500 // caracteres da observação e do motivo, igual à API

// Mesmas regras da API, salvo as que dependem do cadastro: mínimo de dias, admissão e datas já ocupadas.
// "dados" só serve quando "erros" está vazio
export function validarPedido(campos: CamposPedido, hoje: string): { erros: ErrosPedido; dados: DadosPedido } {
  const erros: ErrosPedido = {}
  const observacao = campos.observacao.trim()

  // No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
  if (!campos.inicio) erros.inicio = 'Informe a data de início.'
  else if (campos.inicio < hoje) erros.inicio = 'O início não pode ser antes de hoje.'
  if (!campos.fim) erros.fim = 'Informe a data de fim.'
  else if (campos.inicio && campos.fim < campos.inicio) erros.fim = 'O fim não pode ser antes do início.'
  if (observacao.length > MAXIMO) erros.observacao = `A observação deve ter no máximo ${MAXIMO} caracteres.`

  return { erros, dados: { inicio: campos.inicio, fim: campos.fim, observacao: observacao || null } }
}

// O motivo da recusa. undefined: está certo
export function erroDoMotivo(motivo: string): string | undefined {
  const limpo = motivo.trim()
  if (!limpo) return 'Informe o motivo da recusa.'
  if (limpo.length > MAXIMO) return `O motivo deve ter no máximo ${MAXIMO} caracteres.`
}

export const textoDeDias = (dias: number) => (dias === 1 ? '1 dia' : `${dias} dias`)

// Quantos dias o pedido tem, com o primeiro e o último. undefined: falta uma data ou estão trocadas
export function diasDoPedido({ inicio, fim }: Pick<CamposPedido, 'inicio' | 'fim'>): number | undefined {
  if (!inicio || !fim || fim < inicio) return
  return (Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 86_400_000 + 1
}

// "28/12/2026" ou "28/12/2026 a 30/12/2026"
export const textoDoPeriodo = ({ inicio, fim }: Pick<CamposPedido, 'inicio' | 'fim'>) =>
  inicio === fim ? data(inicio) : `${data(inicio)} a ${data(fim)}`

// Os avisos da tela inicial. Lista vazia: nada a dizer

export const respostasNovas = (minhas: MinhaSolicitacao[]) =>
  minhas
    .filter((s) => s.nova)
    .map((s) => ({
      id: s.id,
      texto: `Seu ${s.tipo === 'ATESTADO' ? 'atestado' : 'pedido de férias'} de ${textoDoPeriodo(s)} foi ${s.status === 'APROVADA' ? 'aprovado' : 'recusado'}.`,
    }))

// O próprio pedido fica de fora: outra pessoa precisa responder
export function textoAResponder(abertas: SolicitacaoDaEquipe[]): string | undefined {
  const quantas = abertas.filter((s) => !s.propria).length
  if (quantas > 0) return quantas === 1 ? '1 solicitação espera resposta.' : `${quantas} solicitações esperam resposta.`
}
