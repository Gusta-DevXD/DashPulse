// Contas com horas e meses. A API trabalha em minutos inteiros; a tela mostra HH:MM

const dois = (n: number) => String(n).padStart(2, '0')

// 510 vira "08:30"
export const hhmm = (minutos: number) => `${dois(Math.floor(Math.abs(minutos) / 60))}:${dois(Math.abs(minutos) % 60)}`

// Saldo com sinal: "+01:30", "−00:26" (sinal de menos de verdade, que o leitor de tela lê) e "00:00"
export const saldoHhmm = (minutos: number) => (minutos === 0 ? '00:00' : `${minutos > 0 ? '+' : '−'}${hhmm(minutos)}`)

// Lê "8:30", "08:30", "8" (horas cheias) ou só números, "0830" e "830" (o teclado numérico do
// celular não tem ":"). null: inválido. No máximo 24:00
export function lerHhmm(texto: string): number | null {
  const t = texto.trim()
  // 1 ou 2 dígitos são horas cheias; 3 ou 4 são horas e minutos (os dois últimos)
  const m = t.match(/^(\d{1,2})(?::([0-5]\d))?$/) ?? t.match(/^(\d{1,2})([0-5]\d)$/)
  if (!m) return null
  const minutos = Number(m[1]) * 60 + Number(m[2] ?? 0)
  return minutos <= 1440 ? minutos : null
}

// O mês do <input type="month"> ("2026-11") vira o período da API. Sem passar por Date no fuso local
export function periodoDoMes(mes: string): { de: string; ate: string } {
  const [ano, numero] = mes.split('-').map(Number) as [number, number]
  const ultimo = new Date(Date.UTC(ano, numero, 0)).getUTCDate()
  return { de: `${mes}-01`, ate: `${mes}-${dois(ultimo)}` }
}

export const mesDe = (iso: string) => iso.slice(0, 7)

// "2026-12": ano e mês completos, como o <input type="month"> entrega
export const ehMes = (texto: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(texto)

// "2026-12" mais 1 dá "2027-01"; menos 1 dá "2026-11"
export function somarMes(mes: string, quantos: number): string {
  const [ano, numero] = mes.split('-').map(Number) as [number, number]
  const total = ano * 12 + (numero - 1) + quantos // meses contados desde o ano zero
  return `${Math.floor(total / 12)}-${dois((total % 12) + 1)}`
}

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
export const diaDaSemana = (iso: string) => DIAS[new Date(`${iso}T00:00:00Z`).getUTCDay()]!

// "2026-12-31" mais 1 dá "2027-01-01". Em UTC, para o fuso não mudar o dia
export const somarDias = (iso: string, quantos: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + quantos * 86_400_000).toISOString().slice(0, 10)

// "2026-12-30": um dia que existe, de 2000 a 2099. O endereço pode trazer qualquer texto
export const ehData = (texto: string) => /^20\d{2}-(0[1-9]|1[0-2])-\d{2}$/.test(texto) && texto >= `${mesDe(texto)}-01` && texto <= periodoDoMes(mesDe(texto)).ate

// O domingo que começa a semana do dia
export const domingoDe = (iso: string) => somarDias(iso, -new Date(`${iso}T00:00:00Z`).getUTCDay())
