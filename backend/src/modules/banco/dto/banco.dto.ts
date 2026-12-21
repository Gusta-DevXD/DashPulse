import { z } from "zod";
import { hojeNoBrasil } from "../../../shared/regras/datas.js";
import { data } from "../../../shared/validation/data.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { semCaractereNulo, semControleExcetoQuebra } from "../../../shared/validation/texto.js";

// Início do controle: não pode ser futuro
export const InicioSchema = z.object(
  { data: data("a data de início").refine((v) => v <= hojeNoBrasil(), "O início não pode ser uma data futura.") },
  "Envie a data de início.",
);

// Um lançamento manual. Positivo é crédito, negativo é débito; no máximo 24h por lançamento
export const AjusteSchema = z.object(
  {
    colaboradorId: z
      .number("Escolha o colaborador.")
      .int("Escolha o colaborador.")
      .positive("Escolha o colaborador.")
      .max(2147483647, "Escolha o colaborador."),
    data: data("a data do lançamento").refine((v) => v <= hojeNoBrasil(), "O lançamento não pode ser de uma data futura."),
    minutos: z
      .number("Informe os minutos.")
      .int("Informe os minutos como número inteiro.")
      .min(-1440, "O lançamento pode ter no máximo 24 horas.")
      .max(1440, "O lançamento pode ter no máximo 24 horas.")
      .refine((v) => v !== 0, "Informe um valor diferente de zero."),
    tipo: z.enum(["SALDO_INICIAL", "AJUSTE"], "Informe o tipo: SALDO_INICIAL ou AJUSTE."),
    motivo: z
      .string("Informe o motivo.")
      .trim()
      .min(3, "Informe o motivo (mínimo de 3 caracteres).")
      .max(200, "O motivo deve ter no máximo 200 caracteres.")
      .refine(semCaractereNulo, "O motivo tem um caractere inválido.")
      .refine(semControleExcetoQuebra, "O motivo tem um caractere inválido."),
  },
  "Envie os dados do lançamento.",
);

export type AjusteInput = z.infer<typeof AjusteSchema>;

// ?colaboradorId=3 (obrigatório)
export const FiltroBancoSchema = z.object({ colaboradorId: IdSchema });
