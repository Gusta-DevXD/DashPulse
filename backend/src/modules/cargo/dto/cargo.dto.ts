import { z } from "zod";
import { semCaractereDeControle, semCaractereNulo, semControleExcetoQuebra, TEM_CARACTERE_VISIVEL } from "../../../shared/validation/texto.js";

// O que o cliente envia para criar ou editar um cargo.
// As mensagens vão para a resposta da API, por isso estão em português
export const CargoSchema = z.object({
  // O trim vem antes do min: um nome só com espaços é rejeitado
  nome: z
    .string("Informe o nome do cargo.")
    .trim()
    .min(1, "Informe o nome do cargo.")
    .max(100, "O nome deve ter no máximo 100 caracteres.")
    .regex(TEM_CARACTERE_VISIVEL, "Informe o nome do cargo.")
    .refine(semCaractereNulo, "O nome tem um caractere inválido.")
    .refine(semCaractereDeControle, "O nome tem um caractere inválido."),

  // Opcional: se não vier ou vier vazia, grava null
  descricao: z
    .string("A descrição deve ser um texto.")
    .trim()
    .max(500, "A descrição deve ter no máximo 500 caracteres.")
    .refine(semCaractereNulo, "A descrição tem um caractere inválido.")
    .refine(semControleExcetoQuebra, "A descrição tem um caractere inválido.")
    .nullish()
    .transform((valor) => valor || null),

  // O limite é o maior valor que cabe no numeric(10,2) do banco
  salarioReferencia: z
    .number("Informe o salário de referência em número.")
    .positive("O salário deve ser maior que zero.")
    .max(99999999.99, "Salário acima do limite.")
    .multipleOf(0.01, "O salário deve ter no máximo 2 casas decimais."),

  cargaHorariaSemanal: z
    .number("Informe a carga horária em número.")
    .int("A carga horária deve ser um número inteiro.")
    .min(1, "A carga horária mínima é 1 hora.")
    .max(44, "A carga horária máxima é 44 horas."),
}, "Envie os dados do cargo."); // mensagem para quando o corpo não vem

// Tipo dos dados já validados
export type CargoInput = z.infer<typeof CargoSchema>;
