const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

// A API manda o dinheiro como texto ("3500.00")
export const dinheiro = (valor: string) => REAIS.format(Number(valor))

// Lê o que a pessoa digita: "3500", "3500,50", "3.500,50" ou com "R$".
// Ponto só como separador de milhar, para "35.00" não virar 3500. null: valor inválido
export function lerDinheiro(texto: string): number | null {
  const limpo = texto.replace(/^\s*R\$/, '').trim()
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(limpo)) return null
  const valor = Number(limpo.replaceAll('.', '').replace(',', '.'))
  return valor > 0 && valor <= 99999999.99 ? valor : null
}

// 1536 vira "2 KB"; 1572864 vira "1,5 MB"
export const tamanhoDeArquivo = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`

// "2026-03-01" vira "01/03/2026". Sem passar por Date, que mudaria o dia conforme o fuso
export const data = (iso: string) => iso.split('-').reverse().join('/')

// Hoje em AAAA-MM-DD, pela data do computador de quem está usando (não em UTC)
export function hojeLocal(agora = new Date()): string {
  const doisDigitos = (n: number) => String(n).padStart(2, '0')
  return `${agora.getFullYear()}-${doisDigitos(agora.getMonth() + 1)}-${doisDigitos(agora.getDate())}`
}

// Momento vindo da API (ISO), no fuso de quem está olhando: "18/12/2026, 14:05"
const DATA_HORA = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
export const dataHora = (iso: string) => DATA_HORA.format(new Date(iso))

// "vence hoje", "vence em 3 dias", "venceu há 2 dias"
export function quandoVence(dias: number): string {
  if (dias === 0) return 'vence hoje'
  if (dias > 0) return `vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`
  return `venceu há ${-dias} ${dias === -1 ? 'dia' : 'dias'}`
}
