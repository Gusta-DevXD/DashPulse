const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

// A API manda o dinheiro como texto ("3500.00")
export const dinheiro = (valor: string) => REAIS.format(Number(valor))
