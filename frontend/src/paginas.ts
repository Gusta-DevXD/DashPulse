import type { Perfil } from './api/api'

// Nomes dos perfis como aparecem na tela
export const NOMES_PERFIS: Record<Perfil, string> = {
  ADMIN: 'Administrador',
  FINANCEIRO: 'Financeiro',
  RH: 'RH',
  GESTOR: 'Gestor',
  FUNCIONARIO: 'Funcionário',
}

// Quem consulta cargos e colaboradores, igual às rotas da API
const CONSULTA: Perfil[] = ['ADMIN', 'RH', 'FINANCEIRO', 'GESTOR']

// Quem marca reuniões, igual às rotas da API
const MARCA_REUNIOES: Perfil[] = ['ADMIN', 'RH', 'GESTOR']

// Quem cadastra e consulta vales, igual às rotas da API
const VALES: Perfil[] = ['ADMIN', 'RH', 'FINANCEIRO']

// Telas do menu, na ordem em que aparecem. Sem "perfis", todos veem
const PAGINAS: { caminho: string; nome: string; grupo: string; perfis?: Perfil[] }[] = [
  { caminho: '/', nome: 'Início', grupo: 'Geral' },
  // Quem consulta colaboradores vê, igual à rota da API; os exames só chegam para ADMIN e RH
  { caminho: '/pendencias', nome: 'Pendências', grupo: 'Geral', perfis: CONSULTA },
  // Todos daqui marcam; o GESTOR só altera as que ele marcou (a API confere)
  { caminho: '/eventos', nome: 'Reuniões', grupo: 'Geral', perfis: MARCA_REUNIOES },
  { caminho: '/colaboradores', nome: 'Colaboradores', grupo: 'Recursos humanos', perfis: CONSULTA },
  { caminho: '/cargos', nome: 'Cargos', grupo: 'Recursos humanos', perfis: CONSULTA },
  // Dado de saúde (LGPD): só ADMIN e RH, igual à rota da API
  { caminho: '/exames', nome: 'Exames e ASO', grupo: 'Recursos humanos', perfis: ['ADMIN', 'RH'] },
  // O GESTOR consulta para planejar a equipe, igual à rota da API
  { caminho: '/ausencias', nome: 'Férias e afastamentos', grupo: 'Recursos humanos', perfis: ['ADMIN', 'RH', 'GESTOR'] },
  // Quem lança férias responde aos pedidos, igual à rota da API
  { caminho: '/solicitacoes', nome: 'Solicitações', grupo: 'Recursos humanos', perfis: ['ADMIN', 'RH'] },
  // Igual às férias: o GESTOR consulta, sem o motivo, que pode ser um atestado
  { caminho: '/faltas', nome: 'Faltas', grupo: 'Recursos humanos', perfis: ['ADMIN', 'RH', 'GESTOR'] },
  // O ponto: o espelho é da equipe (como as faltas); "Meu ponto" é de qualquer um, só dos próprios dados
  { caminho: '/espelho', nome: 'Espelho de ponto', grupo: 'Ponto', perfis: ['ADMIN', 'RH', 'GESTOR'] },
  { caminho: '/meu-ponto', nome: 'Meu ponto', grupo: 'Ponto' },
  { caminho: '/marcacoes', nome: 'Marcações', grupo: 'Ponto', perfis: ['ADMIN', 'RH'] },
  { caminho: '/horarios', nome: 'Horários', grupo: 'Ponto', perfis: ['ADMIN', 'RH'] },
  { caminho: '/feriados', nome: 'Feriados', grupo: 'Ponto', perfis: ['ADMIN', 'RH', 'GESTOR'] },
  { caminho: '/vales', nome: 'Vales', grupo: 'Benefícios', perfis: VALES },
  { caminho: '/tipos-vale', nome: 'Tipos de vale', grupo: 'Benefícios', perfis: VALES },
  { caminho: '/usuarios', nome: 'Usuários', grupo: 'Administração', perfis: ['ADMIN'] },
  // Os próprios dados, de qualquer perfil: quem está no RH também é colaborador
  { caminho: '/meus-dados', nome: 'Meus dados', grupo: 'Minha conta' },
  { caminho: '/minhas-solicitacoes', nome: 'Minhas solicitações', grupo: 'Minha conta' },
  { caminho: '/trocar-senha', nome: 'Trocar senha', grupo: 'Minha conta' },
  { caminho: '/segundo-fator', nome: 'Segundo fator', grupo: 'Minha conta' },
]

// Só organiza a tela: quem barra o acesso de verdade é a API
export function paginasDe(perfil: Perfil) {
  return PAGINAS.filter((pagina) => !pagina.perfis || pagina.perfis.includes(perfil))
}

// Quem cria, edita e exclui cargos e colaboradores, igual às rotas da API
export const podeAlterar = (perfil: Perfil) => perfil === 'ADMIN' || perfil === 'RH'

// Quem abre os vales de um colaborador e o cadastro de tipos
export const podeVerVales = (perfil: Perfil) => VALES.includes(perfil)

// Quem fecha, reabre e marca pagamento. O RH só confere
export const podeFecharVales = (perfil: Perfil) => perfil === 'ADMIN' || perfil === 'FINANCEIRO'

// Quem abre as telas de criar e editar reunião
export const podeMarcarReunioes = (perfil: Perfil) => MARCA_REUNIOES.includes(perfil)
