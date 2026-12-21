// Contas com datas em AAAA-MM-DD. Tudo em UTC, para o horário de verão
// ou o fuso do servidor não mudarem o dia
const DIA = 86_400_000;
const paraData = (iso: string) => new Date(`${iso}T00:00:00Z`);
const paraTexto = (data: Date) => data.toISOString().slice(0, 10);

// Hoje em AAAA-MM-DD, no horário de Brasília: perto da meia-noite o UTC já seria amanhã
export const hojeNoBrasil = (agora = new Date()) =>
  agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export const somarDias = (iso: string, dias: number) => paraTexto(new Date(paraData(iso).getTime() + dias * DIA));

// 29/02 mais um ano vira 01/03, como o calendário trabalhista conta
export function somarAnos(iso: string, anos: number): string {
  const data = paraData(iso);
  data.setUTCFullYear(data.getUTCFullYear() + anos);
  return paraTexto(data);
}

// Quantidade de dias de "inicio" a "fim", contando os dois
export const diasEntre = (inicio: string, fim: string) =>
  Math.round((paraData(fim).getTime() - paraData(inicio).getTime()) / DIA) + 1;
