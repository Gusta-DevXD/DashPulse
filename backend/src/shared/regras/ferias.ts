import { diasEntre, somarAnos, somarDias } from "./datas.js";

export const DIAS_DE_FERIAS = 30;

// Dias de férias a que a pessoa tem direito, conforme as faltas injustificadas
// do período aquisitivo (CLT, art. 130)
export function diasDeDireito(faltas: number): number {
  if (faltas <= 5) return DIAS_DE_FERIAS;
  if (faltas <= 14) return 24;
  if (faltas <= 23) return 18;
  if (faltas <= 32) return 12;
  return 0; // mais de 32 faltas: perde o direito
}

// Um período aquisitivo e o prazo para conceder as férias dele
export interface PeriodoFerias {
  inicio: string; // aquisitivo: 12 meses a partir da admissão (ou do aniversário dela)
  fim: string;
  limite: string; // último dia do concessivo (12 meses depois do aquisitivo)
  faltas: number; // injustificadas dentro do período aquisitivo
  diasDeDireito: number; // 30, 24, 18, 12 ou 0, pelo art. 130
  diasGozados: number;
  diasRestantes: number;
  iniciarAte: string | null; // último dia para começar o que falta sem pagar em dobro; null se nada falta
  completo: boolean; // o aquisitivo já terminou: as férias já podem ser exigidas
}

type Ausencia = { tipo: "FERIAS" | "AFASTAMENTO"; inicio: string; fim: string };

// Monta os períodos desde a admissão até hoje e desconta as férias registradas,
// sempre do período mais antigo com saldo (como o RH costuma lançar).
// "faltas" são as datas (AAAA-MM-DD) das faltas injustificadas: cada uma reduz o direito do período em que cai.
// Não trata afastamentos que suspendem ou zeram o período (art. 133)
export function periodosDeFerias(admissao: string, ausencias: Ausencia[], hoje: string, faltas: string[] = []): PeriodoFerias[] {
  const periodos: PeriodoFerias[] = [];
  // Um período por aniversário da admissão já alcançado, inclusive o que está correndo
  for (let n = 0; somarAnos(admissao, n) <= hoje; n++) {
    const inicio = somarAnos(admissao, n);
    const fim = somarDias(somarAnos(admissao, n + 1), -1);
    // Só as faltas dentro deste aquisitivo reduzem as férias dele
    const dentro = faltas.filter((dia) => dia >= inicio && dia <= fim).length;
    const direito = diasDeDireito(dentro);
    periodos.push({
      inicio,
      fim,
      limite: somarDias(somarAnos(admissao, n + 2), -1),
      faltas: dentro,
      diasDeDireito: direito,
      diasGozados: 0,
      diasRestantes: direito,
      iniciarAte: null,
      completo: fim < hoje,
    });
  }

  // Férias em ordem de início; cada uma consome o saldo dos períodos mais antigos,
  // e uma férias maior que o saldo continua no período seguinte
  const ferias = ausencias.filter((a) => a.tipo === "FERIAS").sort((a, b) => a.inicio.localeCompare(b.inicio));
  for (const { inicio, fim } of ferias) {
    let dias = diasEntre(inicio, fim);
    for (const periodo of periodos) {
      if (dias === 0) break;
      const usados = Math.min(dias, periodo.diasRestantes);
      periodo.diasGozados += usados;
      periodo.diasRestantes -= usados;
      dias -= usados;
    }
    // Sobrou (férias além de todos os períodos): não há saldo onde descontar, então é ignorado
  }

  // O que falta precisa caber inteiro antes do limite: os dias depois dele são pagos em dobro (art. 137)
  for (const periodo of periodos) {
    if (periodo.diasRestantes > 0) periodo.iniciarAte = somarDias(periodo.limite, 1 - periodo.diasRestantes);
  }
  return periodos;
}
