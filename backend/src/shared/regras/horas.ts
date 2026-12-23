import { somarDias } from "./datas.js";

// Horas sempre em minutos inteiros: evita erro de ponto flutuante e a soma fica simples
export const hhmmParaMin = (hhmm: string): number => {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

// 510 vira "08:30"; negativo vira "-00:26"
export const minParaHhmm = (min: number): string => {
  const abs = Math.abs(min);
  const texto = `${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  return min < 0 ? `-${texto}` : texto;
};

// Carga (jornada) de cada dia da semana, em minutos. Índice 0 = domingo, como no Date
export type Jornada = [number, number, number, number, number, number, number];

export interface Marcacao {
  data: string; // AAAA-MM-DD
  hora: string; // HH:MM
}

export interface DiaCalculado {
  data: string;
  carga: number; // minutos que deveria trabalhar
  trabalhado: number;
  extras: number; // o que passou da carga
  faltas: number; // o que faltou para a carga
  saldo: number; // extras - faltas
  incompleto: boolean; // número ímpar de marcações: falta uma entrada ou saída
}

// Dia da semana de uma data AAAA-MM-DD, em UTC (mesmo cuidado de datas.ts)
export const diaDaSemana = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

// Soma os pares entrada/saída do dia, na ordem das horas. Sobra ímpar fica de fora
function minutosTrabalhados(horas: string[]): { total: number; incompleto: boolean } {
  const ordenadas = horas.map(hhmmParaMin).sort((a, b) => a - b);
  let total = 0;
  for (let i = 0; i + 1 < ordenadas.length; i += 2) total += (ordenadas[i + 1] ?? 0) - (ordenadas[i] ?? 0);
  return { total, incompleto: ordenadas.length % 2 === 1 };
}

// Calcula cada dia de "inicio" a "fim", contando os dois. "feriados" são datas de carga zero.
// Dia com carga e sem marcação vira falta; folga e feriado ficam zerados.
export function calcularDias(
  jornada: Jornada,
  marcacoes: Marcacao[],
  inicio: string,
  fim: string,
  feriados: string[] = [],
): DiaCalculado[] {
  const porDia = new Map<string, string[]>();
  for (const m of marcacoes) porDia.set(m.data, [...(porDia.get(m.data) ?? []), m.hora]);

  const dias: DiaCalculado[] = [];
  for (let data = inicio; data <= fim; data = somarDias(data, 1)) {
    const carga = feriados.includes(data) ? 0 : jornada[diaDaSemana(data)] ?? 0;
    const { total, incompleto } = minutosTrabalhados(porDia.get(data) ?? []);
    const extras = Math.max(total - carga, 0);
    const faltas = Math.max(carga - total, 0);
    dias.push({ data, carga, trabalhado: total, extras, faltas, saldo: extras - faltas, incompleto });
  }
  return dias;
}

// Totais do período, como a linha TOTAIS do espelho
export const totalizar = (dias: DiaCalculado[]) => ({
  carga: dias.reduce((s, d) => s + d.carga, 0),
  trabalhado: dias.reduce((s, d) => s + d.trabalhado, 0),
  extras: dias.reduce((s, d) => s + d.extras, 0),
  faltas: dias.reduce((s, d) => s + d.faltas, 0),
  saldo: dias.reduce((s, d) => s + d.saldo, 0),
});
