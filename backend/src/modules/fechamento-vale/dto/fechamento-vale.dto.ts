import { z } from "zod";
import { data } from "../../../shared/validation/data.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { mes } from "../../../shared/validation/mes.js";
import { semCaractereDeControle, TEM_CARACTERE_VISIVEL } from "../../../shared/validation/texto.js";

const id = z.number("Item inválido.").int("Item inválido.").positive("Item inválido.").max(2147483647, "Item inválido.");

const ItemSchema = z
  .object(
    {
      valeId: id,
      // Só para quem não tem horário cadastrado. O limite do mês quem confere é o service
      dias: z.number("Informe os dias em número.").int("Os dias devem ser um número inteiro.").min(0, "Os dias não podem ser negativos.").nullish(),
      ajuste: z
        .number("Informe o ajuste em número.")
        .min(-99999.99, "Ajuste acima do limite.")
        .max(99999.99, "Ajuste acima do limite.")
        .multipleOf(0.01, "O ajuste deve ter no máximo 2 casas decimais.")
        .default(0),
      ajusteMotivo: z
        .string("Informe o motivo do ajuste.")
        .trim()
        .max(200, "O motivo deve ter no máximo 200 caracteres.")
        .refine(semCaractereDeControle, "O motivo tem um caractere inválido.")
        .nullish(),
      // O total que a tela mostrou: a API recalcula e recusa se for outro
      total: z.number("Informe o total de cada item."),
    },
    "Item inválido.",
  )
  .refine((i) => i.ajuste === 0 || TEM_CARACTERE_VISIVEL.test(i.ajusteMotivo ?? ""), "Informe o motivo do ajuste.");

export const FechamentoSchema = z.object(
  {
    mes: mes.unwrap(), // sem o mês atual como padrão: aqui é obrigatório
    itens: z
      .array(ItemSchema, "Envie os itens do mês.")
      .refine((itens) => new Set(itens.map((i) => i.valeId)).size === itens.length, "Há um item repetido."),
  },
  "Envie os dados do fechamento.",
);
export type FechamentoInput = z.infer<typeof FechamentoSchema>;

// pagoEm null desfaz a marcação
export const PagamentoSchema = z.object(
  {
    itens: z.array(id, "Escolha os itens.").min(1, "Escolha pelo menos um item.").max(5000, "Itens demais de uma vez."),
    pagoEm: data("a data do pagamento").nullable(),
  },
  "Envie os dados do pagamento.",
);
export type PagamentoInput = z.infer<typeof PagamentoSchema>;

export const FiltroMesSchema = z.object({ mes });
export const FiltroHistoricoSchema = z.object({ colaboradorId: IdSchema });
