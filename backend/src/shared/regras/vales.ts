import { limitesDoMes, somarDias } from "./datas.js";
import { diaDaSemana, type Jornada } from "./horas.js";

// Iguais ao enum BaseVale do schema.prisma
export const BASES_VALE = ["DIARIO", "MENSAL"] as const;
export type BaseVale = (typeof BASES_VALE)[number];

// Datas em AAAA-MM-DD: comparar o texto é o mesmo que comparar as datas. "fim" é o último dia
interface Periodo {
  inicio: string;
  fim: string | null; // null: sem data para acabar
}

export interface Vigencia extends Periodo {
  valeId: number;
}

export interface DadosVale {
  base: BaseVale;
  descontaFaltas: boolean;
  vigencias: Vigencia[]; // todas as do mesmo colaborador e tipo; nunca se sobrepõem
  admissao: string;
  dataFim: string | null; // fim do estágio
  jornada: Jornada | null; // null: sem horário cadastrado
  feriados: string[]; // do mês do vale e do período das faltas
  ausencias: { inicio: string; fim: string }[]; // férias e afastamentos
  faltas: string[];
}

export interface VigenciaCalculada {
  valeId: number;
  dias: number | null; // null no MENSAL, ou quando falta o horário e os dias precisam ser digitados
  faltas: number;
}

const contem = (p: Periodo, data: string) => p.inicio <= data && (p.fim === null || data <= p.fim);

// O que a pessoa recebe de um tipo de vale no mês "AAAA-MM". Costuma ser um item;
// são dois quando o valor por dia mudou no meio do mês
export function calcularVale(dados: DadosVale, mes: string, faltasDe: string, faltasAte: string): VigenciaCalculada[] {
  const { de, ate } = limitesDoMes(mes);
  const contrato: Periodo = { inicio: dados.admissao, fim: dados.dataFim };

  // Os dias do mês em que cada vigência vale, já dentro do contrato
  const diasDoMes: string[] = [];
  for (let data = de; data <= ate; data = somarDias(data, 1)) if (contem(contrato, data)) diasDoMes.push(data);
  const noMes = dados.vigencias
    .map((v) => ({ ...v, dias: diasDoMes.filter((data) => contem(v, data)) }))
    .filter((v) => v.dias.length > 0)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));

  // Por mês o valor é cheio e sem faltas. Se mudou no meio do mês, vale o último
  if (dados.base === "MENSAL") return noMes.slice(-1).map((v) => ({ valeId: v.valeId, dias: null, faltas: 0 }));

  // Sem horário não dá para saber as folgas: só o feriado e a ausência são descartados
  const deTrabalho = (data: string) =>
    (dados.jornada === null || dados.jornada[diaDaSemana(data)]! > 0) &&
    !dados.feriados.includes(data) &&
    !dados.ausencias.some((a) => contem(a, data));

  // Só desconta a falta de um dia em que a pessoa tinha este tipo de vale
  const faltas = dados.descontaFaltas
    ? dados.faltas.filter((f) => faltasDe <= f && f <= faltasAte && deTrabalho(f) && dados.vigencias.some((v) => contem(v, f)))
    : [];

  return noMes.map((v, i) => ({
    valeId: v.valeId,
    dias: dados.jornada === null ? null : v.dias.filter(deTrabalho).length,
    // A falta sai da vigência em que caiu. Se essa já acabou (o valor mudou depois),
    // sai da primeira do mês, para o desconto não se perder
    faltas: faltas.filter((f) => contem(v, f) || (i === 0 && !noMes.some((outra) => contem(outra, f)))).length,
  }));
}

// Dinheiro em centavos inteiros, para não errar na soma. O banco entrega o numeric como texto
export const paraCentavos = (valor: string | number) => Math.round(Number(valor) * 100);
export const deCentavos = (centavos: number) => (centavos / 100).toFixed(2);

// Total de um item, em centavos. "dias" null conta só no MENSAL, que paga o valor cheio
export function totalDoVale(
  item: { base: BaseVale; valor: number; dias: number | null; faltas: number; ajuste: number },
): number {
  // Mais faltas do que dias não gera dívida para o mês seguinte
  const quantidade = item.base === "MENSAL" ? 1 : Math.max(0, (item.dias ?? 0) - item.faltas);
  return Math.max(0, quantidade * item.valor + item.ajuste);
}

// As faltas que um fechamento desconta: do dia seguinte ao corte anterior até ontem.
// No primeiro fechamento, desde o dia 1º do mês anterior ao do vale.
// Dois fechamentos no mesmo dia deixam o segundo sem dias: faltasDe fica depois de faltasAte
export function periodoDasFaltas(mes: string, corteAnterior: string | null, hoje: string): { faltasDe: string; faltasAte: string } {
  const mesAnterior = somarDias(`${mes}-01`, -1).slice(0, 7);
  return {
    faltasDe: corteAnterior === null ? `${mesAnterior}-01` : somarDias(corteAnterior, 1),
    faltasAte: somarDias(hoje, -1),
  };
}
