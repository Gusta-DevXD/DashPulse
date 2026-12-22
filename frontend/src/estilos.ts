// Classes repetidas entre as telas. As cores vêm do index.css
export const FUNDO = 'min-h-svh bg-fundo text-texto'
export const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-principal'
export const BOTAO =
  'h-11 cursor-pointer rounded-md bg-principal px-5 font-medium text-sobre-principal hover:bg-principal-hover aria-disabled:cursor-wait aria-disabled:opacity-70'
export const ERRO = 'text-sm text-erro'
// Campo de formulário. text-base (16px) evita o zoom no celular; h-11 dá 44px de alvo de toque
export const CAMPO =
  'h-11 w-full rounded-md border border-borda bg-cartao px-3 text-base shadow-md shadow-sombra aria-invalid:border-erro'
export const BOTAO_SECUNDARIO =
  'inline-flex h-11 cursor-pointer items-center rounded-md border border-borda px-5 font-medium hover:bg-texto/5'
// Vermelho fixo nos dois temas: o branco precisa de fundo escuro
export const BOTAO_PERIGO =
  'h-11 cursor-pointer rounded-md bg-red-700 px-5 font-medium text-white hover:bg-red-800 aria-disabled:cursor-wait aria-disabled:opacity-70'
export const CARTAO = 'rounded-xl border border-linha bg-cartao'
// Em tela estreita a tabela rola de lado, dentro do cartão.
// relative: o texto sr-only (position absolute) fica preso na caixa que rola, sem alargar a página
export const TABELA = `relative overflow-x-auto ${CARTAO}`
export const CABECALHO = 'border-b border-linha text-sm text-suave'
export const CELULA = 'px-4 py-3 align-top'
// Status em forma de etiqueta. O texto diz o status: a cor só reforça
export const ETIQUETA = 'inline-block rounded-full px-2.5 py-0.5 text-sm font-medium'
