import { z } from "zod";
import { hojeNoBrasil } from "../../../shared/regras/datas.js";
import { data } from "../../../shared/validation/data.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { camposDoPeriodo, periodoAteUmAno, periodoEmOrdem } from "../../../shared/validation/periodo.js";

// "HH:MM" de 00:00 a 23:59, como o relógio mostra
const hora = z
  .string("Informe a hora no formato HH:MM.")
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Informe a hora no formato HH:MM, de 00:00 a 23:59.");

// Marcação de data futura não existe: só de hoje para trás
const dataMarcacao = data("a data da marcação").refine(
  (valor) => valor <= hojeNoBrasil(),
  "A marcação não pode ser de uma data futura.",
);

// Para criar: o colaborador, o dia e a hora
export const MarcacaoSchema = z.object(
  {
    colaboradorId: z
      .number("Escolha o colaborador.")
      .int("Escolha o colaborador.")
      .positive("Escolha o colaborador.")
      .max(2147483647, "Escolha o colaborador."),
    data: dataMarcacao,
    hora,
  },
  "Envie os dados da marcação.",
);

// Para editar: o colaborador não muda (para trocar, exclua e lance de novo)
export const EdicaoMarcacaoSchema = z.object({ data: dataMarcacao, hora }, "Envie os dados da marcação.");

export type MarcacaoInput = z.infer<typeof MarcacaoSchema>;
export type EdicaoMarcacaoInput = z.infer<typeof EdicaoMarcacaoSchema>;

// A lista é sempre de um colaborador e de um período (o espelho é mensal).
// Na URL tudo chega como texto: ?colaboradorId=3&de=2026-11-01&ate=2026-11-30
export const FiltroMarcacaoSchema = z
  .object({ colaboradorId: IdSchema, ...camposDoPeriodo })
  .refine(periodoEmOrdem, "A data inicial deve ser anterior à final.")
  .refine(periodoAteUmAno, "O período pode ter no máximo 366 dias.");

export type FiltroMarcacao = z.infer<typeof FiltroMarcacaoSchema>;
