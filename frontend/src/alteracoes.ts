import type { Alteracao } from './api/alteracoes'
import { data } from './formato'

// O nome vai separado porque, sendo de um colaborador, vira link
export type Texto = { antes: string; nome: string; depois: string }

type Assunto = {
  rotulo: string
  liga?: string // entre o rótulo e o nome; sem ela, um espaço
  verbos: Record<string, string> // por ação, já no gênero e no número do rótulo
}

const DE = ' de '
const CADASTRADO = { CRIAR: 'criado', EDITAR: 'alterado', EXCLUIR: 'excluído' }
const LANCADO = { ...CADASTRADO, CRIAR: 'lançado' }

const ASSUNTOS: Record<string, Assunto> = {
  Colaborador: { rotulo: 'Cadastro', liga: DE, verbos: { ...CADASTRADO, ATIVAR: 'reativado', DESATIVAR: 'desativado' } },
  Usuario: { rotulo: 'Usuário', verbos: { ...CADASTRADO, ATIVAR: 'ativado', DESATIVAR: 'desativado' } },
  // Ausência e solicitação são escritas pelo tipo
  FERIAS: {
    rotulo: 'Férias',
    liga: DE,
    verbos: { CRIAR: 'lançadas', EDITAR: 'alteradas', EXCLUIR: 'excluídas', APROVAR: 'aprovadas', RECUSAR: 'recusadas' },
  },
  AFASTAMENTO: { rotulo: 'Afastamento', liga: DE, verbos: LANCADO },
  ATESTADO: { rotulo: 'Atestado', liga: DE, verbos: { APROVAR: 'aprovado', RECUSAR: 'recusado' } },
  Falta: { rotulo: 'Falta', liga: DE, verbos: { CRIAR: 'lançada', EDITAR: 'alterada', EXCLUIR: 'excluída' } },
  Exame: { rotulo: 'Exame', liga: DE, verbos: LANCADO },
  Anexo: { rotulo: 'Anexo', liga: DE, verbos: { CRIAR: 'enviado', EXCLUIR: 'excluído' } },
  AjusteHoras: { rotulo: 'Ajuste de horas', liga: DE, verbos: LANCADO },
  ValeColaborador: { rotulo: 'Vale', liga: DE, verbos: LANCADO },
  TipoVale: { rotulo: 'Tipo de vale', verbos: CADASTRADO },
  Cargo: { rotulo: 'Cargo', verbos: CADASTRADO },
  Feriado: { rotulo: 'Feriado', verbos: CADASTRADO },
  Horario: { rotulo: 'Horário', verbos: CADASTRADO },
  Evento: { rotulo: 'Reunião', verbos: { CRIAR: 'marcada', EDITAR: 'alterada', EXCLUIR: 'excluída' } },
  FechamentoVale: { rotulo: 'Vales', liga: DE, verbos: { CRIAR: 'fechados', EXCLUIR: 'reabertos' } },
}
// No fechamento, a única edição é marcar ou desmarcar o pagamento
const PAGAMENTO: Assunto = { rotulo: 'Pagamento dos vales', liga: DE, verbos: { EDITAR: 'alterado' } }

// "Férias de Maria Souza aprovadas", em três partes
export function textoDa({ entidade, acao, tipo, nome, quantidade }: Alteracao): Texto {
  if (entidade === 'Colaborador' && quantidade > 1) return { antes: `${quantidade} colaboradores importados`, nome: '', depois: '' }

  const assunto = entidade === 'FechamentoVale' && acao === 'EDITAR' ? PAGAMENTO : ASSUNTOS[tipo ?? entidade]
  const verbo = assunto?.verbos[acao]
  // API mais nova que a tela aberta: a linha fica genérica, sem derrubar o Início
  if (!assunto || !verbo) return { antes: 'Registro alterado', nome: '', depois: '' }

  const { rotulo, liga = ' ' } = assunto
  if (!nome) return { antes: `${rotulo} ${verbo}`, nome: '', depois: '' }
  const escrito = entidade === 'Evento' ? `"${nome}"` : entidade === 'FechamentoVale' ? data(nome) : nome // "2026-12" vira "12/2026"
  return { antes: rotulo + liga, nome: escrito, depois: ` ${verbo}` }
}
