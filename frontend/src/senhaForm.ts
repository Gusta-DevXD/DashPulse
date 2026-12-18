export type ErrosSenha = { senhaAtual?: string; novaSenha?: string; confirmacao?: string }

// Mesmas regras da API: 8 caracteres no mínimo e 72 bytes no máximo (limite do bcrypt).
// senhaAtual só existe na troca; no link do e-mail ela não é pedida
export function validarSenha(campos: { senhaAtual?: string; novaSenha: string; confirmacao: string }): ErrosSenha {
  const { senhaAtual, novaSenha, confirmacao } = campos
  const erros: ErrosSenha = {}

  // A ordem é a da tela: o foco vai para o primeiro erro
  if (senhaAtual === '') erros.senhaAtual = 'Informe a senha atual.'
  if (novaSenha.length < 8) erros.novaSenha = 'A senha deve ter pelo menos 8 caracteres.'
  else if (new TextEncoder().encode(novaSenha).length > 72) erros.novaSenha = 'A senha é longa demais.'
  else if (novaSenha === senhaAtual) erros.novaSenha = 'A nova senha deve ser diferente da atual.'
  if (confirmacao !== novaSenha) erros.confirmacao = 'As senhas não são iguais.'
  return erros
}
