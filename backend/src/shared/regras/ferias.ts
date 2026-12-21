import { diasEntre, somarAnos, somarDias } from "./datas.js";

export const DIAS_DE_FERIAS = 30;

// Um período aquisitivo e o prazo para conceder as férias dele
export interface PeriodoFerias {
  inicio: string; // aquisitivo: 12 meses a partir da admissão (ou do aniversário dela)
  fim: string;
  limite: string; // último dia do concessivo (12 meses depois do aquisitivo)
  diasGozados: number;
  diasRestantes: number;
  iniciarAte: string | null; // último dia para começar o que falta sem pagar em dobro; null se nada falta
  completo: boolean; // o aquisitivo já terminou: as férias já podem ser exigidas
}

type Ausencia = { tipo: "FERIAS" | "AFASTAMENTO"; inicio: string; fim: string };

// Monta os períodos desde a admissão até hoje e desconta as férias registradas,
// sempre do período mais antigo com saldo (como o RH costuma lançar).
// Não trata faltas (art. 130) nem afastamentos que suspendem ou zeram o período (art. 133)
export function periodosDeFerias(admissao: string, ausencias: Ausencia[], hoje: string): PeriodoFerias[] {
  const periodos: PeriodoFerias[] = [];
  // Um período por aniversário da admissão já alcançado, inclusive o que está correndo
  for (let n = 0; somarAnos(admissao, n) <= hoje; n++) {
    const inicio = somarAnos(admissao, n);
    const fim = somarDias(somarAnos(admissao, n + 1), -1);
    periodos.push({
      inicio,
      fim,
      limite: somarDias(somarAnos(admissao, n + 2), -1),
      diasGozados: 0,
      diasRestantes: DIAS_DE_FERIAS,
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
