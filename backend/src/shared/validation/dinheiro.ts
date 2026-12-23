import { z } from "zod";

// Valor de um vale, em reais. O teto deixa folga para o total do mês (até 31 dias)
// caber no numeric(10,2) do banco
export const valorDoVale = (campo: string) =>
  z
    .number(`Informe ${campo} em número.`)
    .positive("O valor deve ser maior que zero.")
    .max(99999.99, "Valor acima do limite.")
    .multipleOf(0.01, "O valor deve ter no máximo 2 casas decimais.");
