// Banco de horas: saldo acumulado a partir do início do controle.
// Os dias vêm do espelho; os ajustes são lançamentos manuais (minutos, com sinal)
export function calcularBanco(
  dias: { data: string; saldo: number }[],
  ajustes: { data: string; minutos: number }[],
  desde: string,
  hoje: string,
) {
  // Hoje fica de fora: o dia ainda não terminou. No formato AAAA-MM-DD, comparar o texto é comparar as datas
  const saldoDias = dias.filter((d) => d.data >= desde && d.data < hoje).reduce((soma, d) => soma + d.saldo, 0);
  const saldoAjustes = ajustes.filter((a) => a.data >= desde).reduce((soma, a) => soma + a.minutos, 0);
  return { saldoDias, saldoAjustes, saldo: saldoDias + saldoAjustes };
}
