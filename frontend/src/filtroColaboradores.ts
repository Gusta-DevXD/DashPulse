export const POR_PAGINA = 20

export type Situacao = 'ativos' | 'inativos' | 'todos'
export type Filtro = { nome: string; situacao: Situacao; pagina: number }

// O filtro fica no endereço da página, então o "voltar" do navegador o mantém.
// Valor estranho digitado no endereço cai no padrão
export function filtroDe(endereco: URLSearchParams): Filtro {
  const situacao = endereco.get('situacao')
  const pagina = Number(endereco.get('pagina'))
  return {
    nome: (endereco.get('nome') ?? '').trim().slice(0, 100),
    situacao: situacao === 'inativos' || situacao === 'todos' ? situacao : 'ativos',
    pagina: Number.isInteger(pagina) && pagina >= 1 && pagina <= 1_000_000 ? pagina : 1,
  }
}

// O que vai para o endereço da página: só o que difere do padrão
export function enderecoDe({ nome, situacao, pagina }: Filtro): string {
  const busca = new URLSearchParams()
  if (nome) busca.set('nome', nome)
  if (situacao !== 'ativos') busca.set('situacao', situacao)
  if (pagina > 1) busca.set('pagina', String(pagina))
  return busca.size ? `?${busca}` : ''
}

// O que vai para a API, que filtra por ativo=true/false e sem ele traz todos
export function consultaDe({ nome, situacao, pagina }: Filtro): URLSearchParams {
  const consulta = new URLSearchParams({ pagina: String(pagina), porPagina: String(POR_PAGINA) })
  if (nome) consulta.set('nome', nome)
  if (situacao !== 'todos') consulta.set('ativo', String(situacao === 'ativos'))
  return consulta
}
