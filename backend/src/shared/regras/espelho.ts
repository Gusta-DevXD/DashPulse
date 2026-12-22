import { somarDias } from "./datas.js";
import { calcularDias, totalizar, type DiaCalculado, type Jornada, type Marcacao } from "./horas.js";

// Por que um dia não tem carga. É o que a tela mostra no lugar de "falta"
export type MotivoSemCarga = "FERIADO" | "AUSENCIA" | "ABONO" | "ANTES_ADMISSAO" | "FUTURO";

// O que o espelho precisa saber de um colaborador. Tudo em texto AAAA-MM-DD e HH:MM
export interface DadosEspelho {
  admissao: string;
  jornada: Jornada;
  marcacoes: Marcacao[];
  feriados: string[];
  ausencias: { inicio: string; fim: string }[]; // férias e afastamentos
  faltasJustificadas: string[]; // atestado ou abono: não devem horas
}

export interface DiaEspelho extends DiaCalculado {
  semCarga: MotivoSemCarga | null;
  marcacoes: string[]; // "HH:MM", em ordem
}

// Monta o espelho de "inicio" a "fim". "hoje" decide o que ainda não venceu.
// No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
export function montarEspelho(dados: DadosEspelho, inicio: string, fim: string, hoje: string) {
  const horasDoDia = new Map<string, string[]>();
  for (const m of dados.marcacoes) horasDoDia.set(m.data, [...(horasDoDia.get(m.data) ?? []), m.hora]);

  // Um dia só tem um motivo: vale o primeiro da lista (feriado, antes da admissão,
  // ausência, abono, futuro)
  const semCarga = new Map<string, MotivoSemCarga>();
  for (let data = inicio; data <= fim; data = somarDias(data, 1)) {
    if (dados.feriados.includes(data)) semCarga.set(data, "FERIADO");
    else if (data < dados.admissao) semCarga.set(data, "ANTES_ADMISSAO");
    else if (dados.ausencias.some((a) => a.inicio <= data && data <= a.fim)) semCarga.set(data, "AUSENCIA");
    else if (dados.faltasJustificadas.includes(data)) semCarga.set(data, "ABONO");
    // O que ainda não aconteceu não é falta. Hoje só conta depois da primeira batida
    else if (data > hoje || (data === hoje && !horasDoDia.has(data))) semCarga.set(data, "FUTURO");
  }

  // Quem bate ponto num dia sem carga (feriado trabalhado) recebe as horas como extras,
  // porque o cálculo do dia parte de carga zero
  const dias: DiaEspelho[] = calcularDias(dados.jornada, dados.marcacoes, inicio, fim, [...semCarga.keys()]).map(
    (dia) => ({
      ...dia,
      // Hoje o dia ainda está aberto: o que falta para a carga só vira falta quando ele fechar
      ...(dia.data === hoje && { faltas: 0, saldo: dia.extras }),
      semCarga: semCarga.get(dia.data) ?? null,
      marcacoes: [...(horasDoDia.get(dia.data) ?? [])].sort(),
    }),
  );
  return { dias, totais: totalizar(dias) };
}
