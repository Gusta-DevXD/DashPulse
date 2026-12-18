// Classes repetidas entre as telas. Verde e preto
export const FUNDO = 'min-h-svh bg-green-50 text-black dark:bg-black dark:text-green-50'
export const FOCO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black dark:focus-visible:outline-green-500'
// O verde é sempre fundo com texto preto: como cor de texto sobre branco ficaria ilegível
export const BOTAO = 'h-11 cursor-pointer rounded-md bg-green-500 px-5 font-medium text-black hover:bg-green-400 aria-disabled:cursor-wait aria-disabled:opacity-70'
export const ERRO = 'text-sm text-red-700 dark:text-red-400'
// Campo de formulário. text-base (16px) evita o zoom no celular; h-11 dá 44px de alvo de toque.
// No tema escuro a sombra é esverdeada: uma sombra preta sumiria no fundo preto
export const CAMPO =
  'h-11 w-full rounded-md border border-slate-500 bg-white px-3 text-base shadow-md aria-invalid:border-red-700 dark:bg-neutral-950 dark:shadow-green-500/20 dark:aria-invalid:border-red-400'
export const BOTAO_SECUNDARIO =
  'inline-flex h-11 cursor-pointer items-center rounded-md border border-slate-500 px-5 font-medium hover:bg-black/5 dark:hover:bg-white/10'
export const BOTAO_PERIGO =
  'h-11 cursor-pointer rounded-md bg-red-700 px-5 font-medium text-white hover:bg-red-800 aria-disabled:cursor-wait aria-disabled:opacity-70'
