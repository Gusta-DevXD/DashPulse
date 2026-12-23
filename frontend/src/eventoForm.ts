import type { Perfil, Usuario } from './api/api'
import type { DadosEvento, Evento, Pessoa } from './api/eventos'

// O que está no formulário. Data e horas vêm dos campos date e time, já em AAAA-MM-DD e HH:MM
export type CamposEvento = {
  titulo: string
  data: string
  horaInicio: string
  horaFim: string
  local: string
  descricao: string
  participantes: number[]
}
export type ErrosEvento = Partial<Record<keyof CamposEvento, string>>

export const EVENTO_VAZIO: CamposEvento = { titulo: '', data: '', horaInicio: '', horaFim: '', local: '', descricao: '', participantes: [] }

export const camposDe = (evento: Evento): CamposEvento => ({
  titulo: evento.titulo,
  data: evento.data,
  horaInicio: evento.horaInicio,
  horaFim: evento.horaFim,
  local: evento.local ?? '',
  descricao: evento.descricao ?? '',
  participantes: evento.participantes.map((p) => p.id),
})

// ADMIN e RH alteram qualquer reunião; o GESTOR, só as que marcou. Igual à API, que é quem barra
const ALTERA_QUALQUER: Perfil[] = ['ADMIN', 'RH']
export const podeMexer = (evento: Evento, usuario: Usuario) =>
  ALTERA_QUALQUER.includes(usuario.perfil) || evento.criadoPor.id === usuario.id

// Busca por nome sem diferenciar maiúsculas nem acentos ("joao" acha "João")
const simples = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
export function filtrarPessoas(pessoas: Pessoa[], busca: string): Pessoa[] {
  const termo = simples(busca.trim())
  return termo ? pessoas.filter((p) => simples(p.nome).includes(termo)) : pessoas
}

// Mesmas regras da API, salvo convidado inativo, que só a API confere.
// "dados" só serve quando "erros" está vazio
export function validarEvento(campos: CamposEvento): { erros: ErrosEvento; dados: DadosEvento } {
  const erros: ErrosEvento = {}
  const titulo = campos.titulo.trim()
  const local = campos.local.trim()
  const descricao = campos.descricao.trim()

  if (!titulo) erros.titulo = 'Informe o título da reunião.'
  else if (titulo.length > 120) erros.titulo = 'O título deve ter no máximo 120 caracteres.'
  if (!campos.data) erros.data = 'Informe a data da reunião.'
  if (!campos.horaInicio) erros.horaInicio = 'Informe a hora de início.'
  // No formato HH:MM, comparar o texto é o mesmo que comparar as horas
  if (!campos.horaFim) erros.horaFim = 'Informe a hora de fim.'
  else if (campos.horaInicio && campos.horaFim <= campos.horaInicio) erros.horaFim = 'A hora de fim deve ser depois da hora de início.'
  if (local.length > 120) erros.local = 'O local deve ter no máximo 120 caracteres.'
  if (descricao.length > 1000) erros.descricao = 'A descrição deve ter no máximo 1000 caracteres.'
  if (campos.participantes.length === 0) erros.participantes = 'Convide pelo menos uma pessoa.'
  else if (campos.participantes.length > 100) erros.participantes = 'A reunião pode ter no máximo 100 convidados.'

  return {
    erros,
    dados: {
      titulo,
      data: campos.data,
      horaInicio: campos.horaInicio,
      horaFim: campos.horaFim,
      local: local || null,
      descricao: descricao || null,
      participantes: campos.participantes,
    },
  }
}
