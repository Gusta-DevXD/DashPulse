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

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
export const diaDaSemana = (iso: string) => DIAS[new Date(`${iso}T00:00:00Z`).getUTCDay()]!
