import type { Perfil } from './api/api'
import type { DadosUsuario, UsuarioDoSistema } from './api/usuarios'

// O que está digitado no formulário: tudo texto
export type CamposUsuario = { email: string; perfil: Perfil | ''; colaboradorId: string }
export type ErrosUsuario = Partial<Record<keyof CamposUsuario, string>>

export const USUARIO_VAZIO: CamposUsuario = { email: '', perfil: '', colaboradorId: '' }

export const camposDoUsuario = (usuario: UsuarioDoSistema): CamposUsuario => ({
  email: usuario.email,
  perfil: usuario.perfil,
  colaboradorId: String(usuario.colaborador?.id ?? ''),
})

// Avisa os erros comuns antes de enviar. E-mail repetido e vínculo são conferidos pela API.
// "dados" só serve sem "erros"
export function validarUsuario(campos: CamposUsuario): { erros: ErrosUsuario; dados: DadosUsuario } {
  const erros: ErrosUsuario = {}
  const email = campos.email.trim().toLowerCase()

  if (!/^\S+@\S+\.\S+$/.test(email)) erros.email = 'Digite um e-mail válido, como nome@empresa.com.'
  if (!campos.perfil) erros.perfil = 'Escolha o perfil.'

  return {
    erros,
    dados: { email, perfil: campos.perfil || 'FUNCIONARIO', colaboradorId: Number(campos.colaboradorId) || null },
  }
}

// Situação mostrada na lista e no formulário
export function situacaoDe({ ativo, convitePendente }: Pick<UsuarioDoSistema, 'ativo' | 'convitePendente'>) {
  if (!ativo) return 'Inativo'
  return convitePendente ? 'Convite pendente' : 'Ativo'
}
