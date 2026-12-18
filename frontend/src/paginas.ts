import type { Perfil } from './api/api'

// Quem consulta cargos e colaboradores, igual às rotas da API
const CONSULTA: Perfil[] = ['ADMIN', 'RH', 'FINANCEIRO', 'GESTOR']

// Telas do menu. Sem "perfis", todos veem
const PAGINAS: { caminho: string; nome: string; perfis?: Perfil[] }[] = [
  { caminho: '/', nome: 'Início' },
  { caminho: '/colaboradores', nome: 'Colaboradores', perfis: CONSULTA },
  { caminho: '/cargos', nome: 'Cargos', perfis: CONSULTA },
]

// Só organiza a tela: quem barra o acesso de verdade é a API
export function paginasDe(perfil: Perfil) {
  return PAGINAS.filter((pagina) => !pagina.perfis || pagina.perfis.includes(perfil))
}

// Quem cria, edita e exclui cargos e colaboradores, igual às rotas da API
export const podeAlterar = (perfil: Perfil) => perfil === 'ADMIN' || perfil === 'RH'
