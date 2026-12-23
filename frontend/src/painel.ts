import type { Perfil } from './api/api'
import type { ItemCalendario } from './api/calendario'
import type { Pendencia } from './api/pendencias'
import { paginasDe } from './paginas'
import { mesDe, somarDias } from './tempo'

export type TipoCartao = 'VENCIDAS' | 'A_VENCER' | 'FORA_HOJE' | 'ATIVOS' | 'REUNIOES' | 'BANCO'
export type Cartao = { tipo: TipoCartao; nome: string; para?: string }

// Prazo das pendências, igual ao do link dos cartões
export const PRAZO = 30
const MAXIMO = 5 // itens em "Precisa de atenção"

// Nome e tela de cada cartão
const CARTOES: Record<TipoCartao, { nome: string; para: string }> = {
  VENCIDAS: { nome: 'Vencidas', para: `/pendencias?dias=${PRAZO}` },
  A_VENCER: { nome: `Vencem em ${PRAZO} dias`, para: `/pendencias?dias=${PRAZO}` },
  FORA_HOJE: { nome: 'Fora hoje', para: '/ausencias' },
  ATIVOS: { nome: 'Colaboradores ativos', para: '/colaboradores' },
  REUNIOES: { nome: 'Reuniões em 7 dias', para: '/eventos' },
  BANCO: { nome: 'Meu banco de horas', para: '/meu-ponto' },
}

const EQUIPE: TipoCartao[] = ['VENCIDAS', 'A_VENCER', 'FORA_HOJE', 'ATIVOS']
const POR_PERFIL: Record<Perfil, TipoCartao[]> = {
  ADMIN: EQUIPE,
  RH: EQUIPE,
  FINANCEIRO: EQUIPE,
  GESTOR: ['VENCIDAS', 'A_VENCER', 'FORA_HOJE', 'REUNIOES'],
  FUNCIONARIO: ['BANCO', 'FORA_HOJE', 'REUNIOES'],
}

// Os cartões de um perfil (RF07). Só leva à tela quem pode abri-la (RF08)
export function cartoesDe(perfil: Perfil): Cartao[] {
  const telas = paginasDe(perfil).map((pagina) => pagina.caminho)
  return POR_PERFIL[perfil].map((tipo) => {
    const { nome, para } = CARTOES[tipo]
    // O funcionário só recebe férias da API, não afastamentos
    const proprio = tipo === 'FORA_HOJE' && perfil === 'FUNCIONARIO' ? 'De férias hoje' : nome
    return { tipo, nome: proprio, ...(telas.includes(para.split('?')[0]!) ? { para } : {}) }
  })
}

// Quantas vencidas, quantas a vencer (hoje conta) e as primeiras da lista.
// A API já manda por vencimento, então as vencidas vêm antes
export function resumoPendencias(pendencias: Pendencia[]) {
  const vencidas = pendencias.filter((p) => p.situacao === 'VENCIDO').length
  return { vencidas, aVencer: pendencias.length - vencidas, primeiras: pendencias.slice(0, MAXIMO) }
}

// Os meses que os próximos 7 dias tocam: um, ou dois no fim do mês
export const mesesDe = (hoje: string) => [...new Set([mesDe(hoje), mesDe(somarDias(hoje, 6))])]

// Junta as respostas de cada mês. A ausência que atravessa a virada vem nas duas: fica a do primeiro
export const juntarMeses = (meses: ItemCalendario[][], hoje: string) =>
  meses.flatMap((itens, i) => (i === 0 ? itens : itens.filter((item) => item.inicio >= `${mesesDe(hoje)[i]}-01`)))

// Quem está de férias ou afastado no dia. A API não deixa uma pessoa ter duas ausências juntas
export const foraEm = (itens: ItemCalendario[], dia: string) =>
  itens.filter((i) => (i.tipo === 'FERIAS' || i.tipo === 'AFASTAMENTO') && i.inicio <= dia && i.fim >= dia)

// O que começa de hoje a hoje + 6. Os exames já aparecem nas pendências
export const proximosDias = (itens: ItemCalendario[], hoje: string) =>
  itens.filter((i) => i.tipo !== 'EXAME' && i.inicio >= hoje && i.inicio <= somarDias(hoje, 6))

// Banco de horas sem saldo para mostrar: 404 é usuário sem colaborador; 409, sem início ou sem horário
export function avisoDoBanco(status: number): string | undefined {
  if (status === 404) return 'Seu usuário não está ligado a um colaborador. Fale com o RH.'
  if (status === 409) return 'Ainda não iniciado. Fale com o RH.'
}
