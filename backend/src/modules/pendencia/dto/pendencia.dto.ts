import { z } from "zod";

// ?dias=30: até quantos dias à frente procurar. Sem o parâmetro, 60
export const FiltroPendenciaSchema = z.object({
  dias: z.coerce
    .number("O prazo deve ser um número de dias.")
    .int("O prazo deve ser um número inteiro de dias.")
    .min(1, "O prazo deve ser de 1 a 365 dias.")
    .max(365, "O prazo deve ser de 1 a 365 dias.")
    .default(60),
});
