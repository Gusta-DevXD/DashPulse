import { z } from "zod";
import { BASES_VALE } from "../../../shared/regras/vales.js";
import { valorDoVale } from "../../../shared/validation/dinheiro.js";
import { semCaractereDeControle, TEM_CARACTERE_VISIVEL } from "../../../shared/validation/texto.js";

// O que o cliente envia para criar ou editar um tipo de vale
export const TipoValeSchema = z.object(
  {
    nome: z
      .string("Informe o nome do vale.")
      .trim()
      .min(1, "Informe o nome do vale.")
      .max(100, "O nome deve ter no máximo 100 caracteres.")
      .regex(TEM_CARACTERE_VISIVEL, "Informe o nome do vale.")
      .refine(semCaractereDeControle, "O nome tem um caractere inválido."),
    base: z.enum(BASES_VALE, "Escolha se o valor é por dia ou por mês."),
    valorPadrao: valorDoVale("o valor padrão"),
    descontaFaltas: z.boolean("Informe se as faltas são descontadas."), // só tem efeito no DIARIO
    // Inativo: não entra em novos cadastros, mas quem já recebe continua até o vale ser encerrado
    ativo: z.boolean("Informe se o vale está ativo."),
  },
  "Envie os dados do tipo de vale.",
);

export type TipoValeInput = z.infer<typeof TipoValeSchema>;
