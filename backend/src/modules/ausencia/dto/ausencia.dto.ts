import { z } from "zod";
import { hojeNoBrasil, somarAnos } from "../../../shared/regras/datas.js";
import { data } from "../../../shared/validation/data.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { semCaractereNulo, semControleExcetoQuebra } from "../../../shared/validation/texto.js";

// Iguais ao enum TipoAusencia do schema.prisma
export const TIPOS_AUSENCIA = ["FERIAS", "AFASTAMENTO"] as const;

// O que o cliente envia para criar ou editar uma ausência
export const AusenciaSchema = z
  .object(
    {
      colaboradorId: z
        .number("Escolha o colaborador.")
        .int("Escolha o colaborador.")
        .positive("Escolha o colaborador.")
        .max(2147483647, "Escolha o colaborador."),
      tipo: z.enum(TIPOS_AUSENCIA, "Escolha se são férias ou afastamento."),
      // Férias podem ser agendadas, mas não para mais de um ano à frente
      inicio: data("a data de início").refine(
        (valor) => valor <= somarAnos(hojeNoBrasil(), 1),
        "O início não pode passar de um ano à frente.",
      ),
      // Último dia fora do trabalho. Sem teto: um afastamento pelo INSS pode ser longo
      fim: data("a data de fim"),
      motivo: z
        .string("O motivo deve ser um texto.")
        .trim()
        .max(500, "O motivo deve ter no máximo 500 caracteres.")
        .refine(semCaractereNulo, "O motivo tem um caractere inválido.")
        .refine(semControleExcetoQuebra, "O motivo tem um caractere inválido.")
        .nullish()
        .transform((valor) => valor || null),
    },
    "Envie os dados da ausência.",
  )
  // Pode ser no mesmo dia (ausência de um dia só)
  .refine((a) => a.fim >= a.inicio, "O fim não pode ser antes do início.");

export type AusenciaInput = z.infer<typeof AusenciaSchema>;

// ?colaboradorId=3&tipo=FERIAS, os dois opcionais
export const FiltroAusenciaSchema = z.object({
  colaboradorId: IdSchema.optional(),
  tipo: z.enum(TIPOS_AUSENCIA, "Tipo inválido.").optional(),
});
