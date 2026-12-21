import { z } from "zod";
import { data } from "../../../shared/validation/data.js";
import { semCaractereDeControle, semCaractereNulo, TEM_CARACTERE_VISIVEL } from "../../../shared/validation/texto.js";

// O que o cliente envia para criar ou editar um feriado
export const FeriadoSchema = z.object(
  {
    data: data("a data do feriado"),
    nome: z
      .string("Informe o nome do feriado.")
      .trim()
      .min(1, "Informe o nome do feriado.")
      .max(100, "O nome deve ter no máximo 100 caracteres.")
      .regex(TEM_CARACTERE_VISIVEL, "Informe o nome do feriado.")
      .refine(semCaractereNulo, "O nome tem um caractere inválido.")
      .refine(semCaractereDeControle, "O nome tem um caractere inválido."),
  },
  "Envie os dados do feriado.",
);

export type FeriadoInput = z.infer<typeof FeriadoSchema>;

// ?ano=2026 filtra a lista; sem ano, vêm todos
export const FiltroFeriadoSchema = z.object({
  ano: z.coerce
    .number("Informe o ano com números.")
    .int("Informe o ano com números.")
    .min(1900, "Informe o ano a partir de 1900.")
    .max(2200, "Ano acima do limite.")
    .optional(),
});
