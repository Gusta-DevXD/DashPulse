import { chamarApi } from './api'

export type Colaborador = {
  id: number
  nome: string
  dataAdmissao: string // AAAA-MM-DD
  dataFim: string | null
  tipoContrato: 'CLT' | 'ESTAGIO'
  ativo: boolean
  cargoId: number
  // O GESTOR não recebe os quatro abaixo
  cpf?: string
  email?: string | null
  telefone?: string | null
  salario?: string
}

export type PaginaColaboradores = { itens: Colaborador[]; pagina: number; porPagina: number; total: number }

// O que se envia para criar ou editar. A edição substitui o cadastro inteiro
export type DadosColaborador = {
  nome: string
  cpf: string
  email: string
  telefone: string
  dataAdmissao: string
  dataFim: string | null
  tipoContrato: Colaborador['tipoContrato']
  salario: number
  cargoId: number
}

// O "indice" é a posição na lista enviada. Com algum erro, ninguém é gravado
export type Importacao = { importados: number; erros: { indice: number; mensagem: string }[] }

// O id vem do endereço da página: codificado, não escapa da rota
const rota = (id: string) => `/colaboradores/${encodeURIComponent(id)}`

export const listarColaboradores = (consulta: URLSearchParams) => chamarApi<PaginaColaboradores>(`/colaboradores?${consulta}`)
export const buscarColaborador = (id: string) => chamarApi<Colaborador>(rota(id))
export const criarColaborador = (dados: DadosColaborador) =>
  chamarApi<Colaborador>('/colaboradores', { method: 'POST', body: JSON.stringify(dados) })
// Sem confirmar, a API só confere e devolve os erros
export const importarColaboradores = (colaboradores: DadosColaborador[], confirmar: boolean) =>
  chamarApi<Importacao>('/colaboradores/importar', { method: 'POST', body: JSON.stringify({ confirmar, colaboradores }) })
export const editarColaborador = (id: string, dados: DadosColaborador) =>
  chamarApi<Colaborador>(rota(id), { method: 'PUT', body: JSON.stringify(dados) })
// O próprio salário é recusado
export const alterarSalario = (id: string, salario: number) =>
  chamarApi<Colaborador>(`${rota(id)}/salario`, { method: 'PATCH', body: JSON.stringify({ salario }) })
export const alterarStatus = (id: string, ativo: boolean) =>
  chamarApi<Colaborador>(`${rota(id)}/status`, { method: 'PATCH', body: JSON.stringify({ ativo }) })
