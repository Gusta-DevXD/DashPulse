import { chamarApi } from './api'
import type { Colaborador } from './colaboradores'
import type { Pendencia } from './pendencias'

// Um período aquisitivo com saldo e prazo ainda aberto
export type PeriodoFerias = {
  inicio: string // AAAA-MM-DD, como as outras datas
  fim: string
  limite: string // último dia do prazo para conceder
  faltas: number // sem justificativa, dentro do período
  diasDeDireito: number
  diasGozados: number
  diasRestantes: number
  iniciarAte: string | null // último dia para começar e tirar tudo dentro do prazo
  completo: boolean // falso: ainda em andamento
}

export type MeusDados = {
  cadastro: {
    nome: string
    cargo: string
    dataAdmissao: string
    tipoContrato: Colaborador['tipoContrato']
    dataFim: string | null // fim do estágio
    salario: string // no estágio, a bolsa
  }
  ferias: { periodos: PeriodoFerias[]; historico: { inicio: string; fim: string; dias: number }[] }
  faltas: { data: string; justificada: boolean; motivo: string | null }[]
  vales: { mes: string; tipoNome: string; total: string; pagoEm: string | null }[] // só meses fechados
}

// Sem colaboradorId: a API usa sempre o do usuário logado
export const buscarMeusDados = () => chamarApi<MeusDados>('/meu/dados')
export const listarMinhasPendencias = (dias: number) => chamarApi<Pendencia[]>(`/meu/pendencias?dias=${dias}`)
