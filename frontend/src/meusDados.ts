import type { PeriodoFerias } from './api/meu'
import { data } from './formato'

const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`

// A frase de cada período de férias, em "Meus dados"
export function textoDoPeriodo(p: PeriodoFerias, hoje: string): string {
  const frases: string[] = []
  if (!p.completo) frases.push(`${dias(p.diasRestantes)}, liberados depois de ${data(p.fim)}.`)
  else {
    frases.push(`${dias(p.diasRestantes)} a tirar.`)
    // Depois dessa data já não dá para tirar tudo dentro do prazo
    if (p.iniciarAte && p.iniciarAte >= hoje) frases.push(`Comece até ${data(p.iniciarAte)}.`)
    else if (p.iniciarAte) frases.push(`O prazo para começar e tirar tudo passou em ${data(p.iniciarAte)}: fale com o RH.`)
  }
  if (p.diasGozados > 0) frases.push(`Já tirou ${p.diasGozados}.`)
  if (p.diasDeDireito < 30) frases.push(`As ${p.faltas} faltas sem justificativa reduziram o direito para ${dias(p.diasDeDireito)}.`)
  return frases.join(' ')
}
