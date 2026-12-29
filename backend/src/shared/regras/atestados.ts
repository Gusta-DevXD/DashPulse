import { diasEntre, somarDias } from "./datas.js";
import { diaDaSemana, type Jornada } from "./horas.js";

// Regras do atestado enviado pela própria pessoa (RF43). Datas em AAAA-MM-DD

export const LANCAMENTOS = ["FALTAS", "AFASTAMENTO"] as const; // iguais ao enum LancamentoAtestado
export type Lancamento = (typeof LANCAMENTOS)[number];

// A partir do 16º dia o pagamento costuma passar ao INSS
const MAXIMO_COMO_FALTA = 15;

// O que a tela já traz marcado para o RH, que pode trocar
export const sugerirLancamento = (inicio: string, fim: string): Lancamento =>
  diasEntre(inicio, fim) <= MAXIMO_COMO_FALTA ? "FALTAS" : "AFASTAMENTO";

// Os dias do atestado que viram falta: pula feriados e, com horário cadastrado, as folgas.
// Os dias que ainda não chegaram também contam: o atestado já os justifica
export function diasDeFalta(inicio: string, fim: string, jornada: Jornada | null, feriados: string[]): string[] {
  const dias: string[] = [];
  for (let data = inicio; data <= fim; data = somarDias(data, 1)) {
    const folga = jornada !== null && jornada[diaDaSemana(data)] === 0;
    if (!folga && !feriados.includes(data)) dias.push(data);
  }
  return dias;
}

// O que já existe nas datas do atestado
export interface NoPeriodo {
  faltas: number;
  diasComPonto: number;
  ausencia: boolean; // férias ou afastamento
}

// O que o RH precisa saber antes de responder. "enviadoEm" é o dia do envio no Brasil
export function avisosDoAtestado(inicio: string, enviadoEm: string, { faltas, diasComPonto, ausencia }: NoPeriodo): string[] {
  const avisos: string[] = [];
  const atraso = diasEntre(inicio, enviadoEm) - 1;
  if (atraso > 0) avisos.push(`Enviado ${atraso} ${atraso === 1 ? "dia" : "dias"} depois do início.`);
  if (ausencia) avisos.push("Já há férias ou afastamento nessas datas: ajuste antes de aprovar.");
  if (faltas > 0) {
    avisos.push(
      faltas === 1
        ? "Já há 1 falta nessas datas: ela passa a justificada ou, no afastamento, é retirada."
        : `Já há ${faltas} faltas nessas datas: elas passam a justificadas ou, no afastamento, são retiradas.`,
    );
  }
  if (diasComPonto > 0) {
    avisos.push(`Há ponto batido em ${diasComPonto} ${diasComPonto === 1 ? "dia" : "dias"}: ao aprovar, essas horas viram extras.`);
  }
  return avisos;
}
