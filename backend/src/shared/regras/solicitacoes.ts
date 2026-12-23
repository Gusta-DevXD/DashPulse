import { diasEntre, somarDias } from "./datas.js";
import { periodosDeFerias } from "./ferias.js";

export const MINIMO_DE_DIAS = 5; // nenhuma parte das férias pode ser menor (CLT, art. 134)
const ANTECEDENCIA = 30; // dias para avisar o empregado das férias (CLT, art. 135)

export interface PedidoDeFerias {
  inicio: string; // AAAA-MM-DD
  fim: string; // último dia fora do trabalho
  admissao: string;
  tipoContrato: "CLT" | "ESTAGIO";
  ferias: { inicio: string; fim: string }[]; // as já lançadas
  faltas: string[]; // datas das injustificadas (reduzem as férias, art. 130)
}

// O que o RH precisa saber antes de responder. Nada aqui impede a aprovação
export function avaliarPedido(pedido: PedidoDeFerias, hoje: string): { saldo: number | null; avisos: string[] } {
  const { inicio, fim, admissao, tipoContrato, faltas } = pedido;
  const avisos: string[] = [];
  if (inicio < hoje) avisos.push("O início já passou.");
  if (tipoContrato !== "CLT") return { saldo: null, avisos }; // saldo e antecedência são regras da CLT

  // Os períodos como estarão no dia do início: o que se completa até lá já conta.
  // Prazo vencido fica de fora, como em "Meus dados": são férias antigas que podem não ter sido lançadas
  const ferias = pedido.ferias.map((f) => ({ tipo: "FERIAS" as const, ...f }));
  const saldo = periodosDeFerias(admissao, ferias, inicio, faltas)
    .filter((p) => p.completo && p.limite >= hoje)
    .reduce((soma, p) => soma + p.diasRestantes, 0);

  const dias = diasEntre(inicio, fim);
  if (dias > saldo) avisos.push(`Passa do saldo: pede ${dias} dias e tem ${saldo}.`);
  if (inicio >= hoje && inicio < somarDias(hoje, ANTECEDENCIA)) {
    avisos.push(`Faltam menos de ${ANTECEDENCIA} dias para o início (art. 135 da CLT).`);
  }
  return { saldo, avisos };
}
