import { z } from "zod";
import { semCaractereDeControle, semCaractereNulo, TEM_CARACTERE_VISIVEL } from "../../../shared/validation/texto.js";

// Jornada de um dia em minutos (510 = 8h30). Zero = folga
const jornada = (dia: string) =>
  z
    .number(`Informe a jornada de ${dia} em minutos.`)
    .int(`A jornada de ${dia} deve ser um número inteiro de minutos.`)
    .min(0, `A jornada de ${dia} não pode ser negativa.`)
    .max(1440, `A jornada de ${dia} não pode passar de 24 horas.`);

// O que o cliente envia para criar ou editar um horário
export const HorarioSchema = z
  .object(
    {
      nome: z
        .string("Informe o nome do horário.")
        .trim()
        .min(1, "Informe o nome do horário.")
        .max(100, "O nome deve ter no máximo 100 caracteres.")
        .regex(TEM_CARACTERE_VISIVEL, "Informe o nome do horário.")
        .refine(semCaractereNulo, "O nome tem um caractere inválido.")
        .refine(semCaractereDeControle, "O nome tem um caractere inválido."),
      domingo: jornada("domingo"),
      segunda: jornada("segunda"),
      terca: jornada("terça"),
      quarta: jornada("quarta"),
      quinta: jornada("quinta"),
      sexta: jornada("sexta"),
      sabado: jornada("sábado"),
    },
    "Envie os dados do horário.",
  )
  // Um horário sem nenhum dia de trabalho não faria sentido
  .refine(
    (h) => h.domingo + h.segunda + h.terca + h.quarta + h.quinta + h.sexta + h.sabado > 0,
    "O horário precisa ter ao menos um dia de trabalho.",
  );

export type HorarioInput = z.infer<typeof HorarioSchema>;

// Corpo do PUT que liga o colaborador a um horário. null desliga
export const VinculoSchema = z.object(
  {
    horarioId: z
      .number("Informe o horário.")
      .int("Horário inválido.")
      .positive("Horário inválido.")
      .max(2147483647, "Horário inválido.")
      .nullable(),
  },
  "Envie o campo horarioId.",
);
