import { chamarApi } from './api'

// Uma operação da auditoria, já sem os detalhes (RF11)
export type Alteracao = {
  quando: string // ISO
  autor: string // e-mail de quem fez
  entidade: string
  acao: string
  tipo: 'FERIAS' | 'AFASTAMENTO' | 'ATESTADO' | null // só em ausência e solicitação
  nome: string | null // do colaborador ou do registro
  colaboradorId: number | null // para abrir o cadastro
  quantidade: number // mais de 1 só na importação
}

export const listarAlteracoes = () => chamarApi<Alteracao[]>('/alteracoes')
