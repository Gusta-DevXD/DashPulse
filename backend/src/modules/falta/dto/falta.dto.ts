import { z } from "zod";
import { hojeNoBrasil } from "../../../shared/regras/datas.js";
import { data } from "../../../shared/validation/data.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { semCaractereNulo, semControleExcetoQuebra } from "../../../shared/validation/texto.js";

// O que o cliente envia para criar ou editar uma falta (um dia só)
export const FaltaSchema = z.object(
  {
    colaboradorId: z
      .number("Escolha o colaborador.")
      .int("Escolha o colaborador.")
      .positive("Escolha o colaborador.")
      .max(2147483647, "Escolha o colaborador."),
    // Falta futura não existe: só de hoje para trás
    data: data("a data da falta").refine((valor) => valor <= hojeNoBrasil(), "A falta não pode ser de uma data futura."),
    // Atestado ou abono: a falta fica registrada, mas não reduz as férias (art. 130)
    justificada: z.boolean("Informe se a falta foi justificada."),
    motivo: z
      .string("O motivo deve ser um texto.")
      .trim()
      .max(500, "O motivo deve ter no máximo 500 caracteres.")
      .refine(semCaractereNulo, "O motivo tem um caractere inválido.")
      .refine(semControleExcetoQuebra, "O motivo tem um caractere inválido.")
      .nullish()
      .transform((valor) => valor || null),
  },
  "Envie os dados da falta.",
);

export type FaltaInput = z.infer<typeof FaltaSchema>;

// ?colaboradorId=3&justificada=true, os dois opcionais. Na URL o booleano chega como texto
export const FiltroFaltaSchema = z.object({
  colaboradorId: IdSchema.optional(),
  justificada: z
    .enum(["true", "false"], "Informe justificada como true ou false.")
    .transform((valor) => valor === "true")
    .optional(),
});
