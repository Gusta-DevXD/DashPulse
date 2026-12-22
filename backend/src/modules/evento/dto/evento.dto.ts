import { z } from "zod";
import { data } from "../../../shared/validation/data.js";
import { mes } from "../../../shared/validation/mes.js";
import {
  semCaractereDeControle, semCaractereNulo, semControleExcetoQuebra, TEM_CARACTERE_VISIVEL,
} from "../../../shared/validation/texto.js";

// "HH:MM" de 00:00 a 23:59, como na marcação de ponto
const hora = (campo: string) =>
  z
    .string(`Informe ${campo} no formato HH:MM.`)
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, `Informe ${campo} no formato HH:MM, de 00:00 a 23:59.`);

// Id de usuário dentro do corpo: número de verdade, não texto
const convidado = z
  .number("Convidado inválido.")
  .int("Convidado inválido.")
  .positive("Convidado inválido.")
  .max(2147483647, "Convidado inválido.");

// O que o cliente envia para criar ou editar uma reunião
export const EventoSchema = z
  .object(
    {
      titulo: z
        .string("Informe o título da reunião.")
        .trim()
        .min(1, "Informe o título da reunião.")
        .max(120, "O título deve ter no máximo 120 caracteres.")
        .regex(TEM_CARACTERE_VISIVEL, "Informe o título da reunião.")
        .refine(semCaractereNulo, "O título tem um caractere inválido.")
        .refine(semCaractereDeControle, "O título tem um caractere inválido."),
      data: data("a data da reunião"),
      horaInicio: hora("a hora de início"),
      horaFim: hora("a hora de fim"),
      // Opcionais: vazio ou ausente vira null
      local: z
        .string("O local deve ser um texto.")
        .trim()
        .max(120, "O local deve ter no máximo 120 caracteres.")
        .refine(semCaractereNulo, "O local tem um caractere inválido.")
        .refine(semCaractereDeControle, "O local tem um caractere inválido.")
        .nullish()
        .transform((valor) => valor || null),
      descricao: z
        .string("A descrição deve ser um texto.")
        .trim()
        .max(1000, "A descrição deve ter no máximo 1000 caracteres.")
        .refine(semCaractereNulo, "A descrição tem um caractere inválido.")
        .refine(semControleExcetoQuebra, "A descrição tem um caractere inválido.")
        .nullish()
        .transform((valor) => valor || null),
      participantes: z
        .array(convidado, "Escolha os convidados.")
        .min(1, "Convide pelo menos uma pessoa.")
        .max(100, "A reunião pode ter no máximo 100 convidados.")
        .refine((lista) => new Set(lista).size === lista.length, "Há convidado repetido."),
    },
    "Envie os dados da reunião.",
  )
  // No formato HH:MM, comparar o texto é o mesmo que comparar as horas
  .refine((e) => e.horaFim > e.horaInicio, "A hora de fim deve ser depois da hora de início.");

export type EventoInput = z.infer<typeof EventoSchema>;

// ?mes=2026-12
export const FiltroEventoSchema = z.object({ mes });
