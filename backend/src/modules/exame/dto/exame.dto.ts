import { z } from "zod";
import { hojeNoBrasil } from "../../../shared/regras/datas.js";
import { STATUS_EXAME } from "../../../shared/regras/exame.js";
import { dataOpcional } from "../../../shared/validation/data.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { semCaractereNulo, semControleExcetoQuebra } from "../../../shared/validation/texto.js";

// Tipos de ASO da NR-7, iguais ao enum do schema.prisma
export const TIPOS_EXAME = ["ADMISSIONAL", "PERIODICO", "RETORNO_TRABALHO", "MUDANCA_FUNCAO", "DEMISSIONAL"] as const;

// O que o cliente envia para criar ou editar um exame
export const ExameSchema = z
  .object(
    {
      colaboradorId: z
        .number("Escolha o colaborador.")
        .int("Escolha o colaborador.")
        .positive("Escolha o colaborador.")
        .max(2147483647, "Escolha o colaborador."),
      tipo: z.enum(TIPOS_EXAME, "Escolha o tipo do exame."),
      // Vazia: exame agendado ou por fazer
      dataRealizacao: dataOpcional("a data de realização"),
      // Vazia: exame que não precisa ser refeito, como o demissional
      dataVencimento: dataOpcional("a data de vencimento"),
      observacao: z
        .string("A observação deve ser um texto.")
        .trim()
        .max(500, "A observação deve ter no máximo 500 caracteres.")
        .refine(semCaractereNulo, "A observação tem um caractere inválido.")
        .refine(semControleExcetoQuebra, "A observação tem um caractere inválido.")
        .nullish()
        .transform((valor) => valor || null),
    },
    "Envie os dados do exame.",
  )
  // Um exame que ainda vai acontecer fica sem data de realização (pendente)
  .refine((e) => !e.dataRealizacao || e.dataRealizacao <= hojeNoBrasil(), "A data de realização não pode estar no futuro.")
  .refine(
    (e) => !e.dataRealizacao || !e.dataVencimento || e.dataVencimento > e.dataRealizacao,
    "O vencimento deve ser posterior à realização.",
  );

export type ExameInput = z.infer<typeof ExameSchema>;

// ?colaboradorId=3&status=VENCIDO, os dois opcionais
export const FiltroExameSchema = z.object({
  colaboradorId: IdSchema.optional(),
  status: z.enum(STATUS_EXAME, "Status inválido.").optional(),
});
