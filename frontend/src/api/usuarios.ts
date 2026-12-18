import { chamarApi, type Perfil } from './api'
import { listarColaboradores, type Colaborador } from './colaboradores'

export type UsuarioDoSistema = {
  id: number
  email: string
  perfil: Perfil
  ativo: boolean
  convitePendente: boolean // ainda não criou a senha
  colaborador: { id: number; nome: string } | null
}

export type Acesso = {
  acao: 'LOGIN' | 'LOGIN_FALHOU' | 'LOGOUT' | 'TOKEN_REUTILIZADO'
  criadoEm: string
  ip: string | null
  motivo: string | null
}

type Pagina<T> = { itens: T[]; pagina: number; porPagina: number; total: number }

export type DadosUsuario = { email: string; perfil: Perfil; colaboradorId: number | null }

// O id vem do endereço da página: codificado, não escapa da rota
const rota = (id: string) => `/usuarios/${encodeURIComponent(id)}`

export const listarUsuarios = (pagina: number, porPagina: number) =>
  chamarApi<Pagina<UsuarioDoSistema>>(`/usuarios?pagina=${pagina}&porPagina=${porPagina}`)
export const buscarUsuario = (id: string) => chamarApi<UsuarioDoSistema>(rota(id))
export const criarUsuario = (dados: DadosUsuario) =>
  chamarApi<UsuarioDoSistema & { conviteEnviado: boolean }>('/usuarios', { method: 'POST', body: JSON.stringify(dados) })
export const editarUsuario = (id: string, dados: DadosUsuario) =>
  chamarApi<UsuarioDoSistema>(rota(id), { method: 'PUT', body: JSON.stringify(dados) })
export const alterarStatusUsuario = (id: string, ativo: boolean) =>
  chamarApi<UsuarioDoSistema>(`${rota(id)}/status`, { method: 'PATCH', body: JSON.stringify({ ativo }) })
export const enviarLink = (id: string) => chamarApi<void>(`${rota(id)}/convite`, { method: 'POST' })
export const listarAcessos = (id: string, pagina: number) =>
  chamarApi<Pagina<Acesso>>(`${rota(id)}/acessos?pagina=${pagina}&porPagina=10`)

// Para escolher o vínculo. A API entrega no máximo 100 por vez
export async function listarTodosColaboradores(): Promise<Colaborador[]> {
  const todos: Colaborador[] = []
  for (let pagina = 1; ; pagina++) {
    const { itens, total } = await listarColaboradores(new URLSearchParams({ pagina: String(pagina), porPagina: '100' }))
    todos.push(...itens)
    if (itens.length === 0 || todos.length >= total) return todos
  }
}
