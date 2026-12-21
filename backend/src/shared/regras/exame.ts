// Status do exame. É calculado pelas datas, não fica gravado no banco
export const STATUS_EXAME = ["PENDENTE", "REALIZADO", "VENCIDO"] as const;
export type StatusExame = (typeof STATUS_EXAME)[number];

// Hoje em AAAA-MM-DD, no horário de Brasília: perto da meia-noite o UTC já seria amanhã
export const hojeNoBrasil = (agora = new Date()) =>
  agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

// Sem realização: ainda por fazer. Vencido só a partir do dia seguinte ao vencimento.
// No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
export function statusDoExame(
  exame: { dataRealizacao: string | null; dataVencimento: string | null },
  hoje: string,
): StatusExame {
  if (!exame.dataRealizacao) return "PENDENTE";
  if (exame.dataVencimento && exame.dataVencimento < hoje) return "VENCIDO";
  return "REALIZADO";
}
