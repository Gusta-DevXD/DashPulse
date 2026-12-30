import { z } from "zod";
import { IdSchema } from "../../../shared/validation/id.js";
import { mes } from "../../../shared/validation/mes.js";
import { camposDoPeriodo, periodoAteUmAno, periodoEmOrdem } from "../../../shared/validation/periodo.js";

// Espelho de um colaborador, escolhido por quem tem acesso à equipe
export const FiltroEspelhoSchema = z
  .object({ colaboradorId: IdSchema, ...camposDoPeriodo })
  .refine(periodoEmOrdem, "A data inicial deve ser anterior à final.")
  .refine(periodoAteUmAno, "O período pode ter no máximo 366 dias.");

// Espelho de quem está logado: o colaborador vem do usuário, nunca da URL
export const FiltroMeuEspelhoSchema = z
  .object(camposDoPeriodo)
  .refine(periodoEmOrdem, "A data inicial deve ser anterior à final.")
  .refine(periodoAteUmAno, "O período pode ter no máximo 366 dias.");

// O mês de toda a equipe, para a planilha. Sem o mês atual como padrão: aqui é obrigatório
export const FiltroEquipeSchema = z.object({ mes: mes.unwrap() });

export type FiltroEspelho = z.infer<typeof FiltroEspelhoSchema>;
