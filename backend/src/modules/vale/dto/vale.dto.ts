import { z } from "zod";
import { data, dataOpcional } from "../../../shared/validation/data.js";
import { valorDoVale } from "../../../shared/validation/dinheiro.js";
import { IdSchema } from "../../../shared/validation/id.js";

const id = (mensagem: string) => z.number(mensagem).int(mensagem).positive(mensagem).max(2147483647, mensagem);

const campos = {
  valor: valorDoVale("o valor"), // por dia ou por mês, conforme o tipo
  inicio: data("a data de início"),
  fim: dataOpcional("a data de fim"), // último dia; vazio: sem data para acabar
};
const emOrdem = (v: { inicio: string; fim: string | null }) => v.fim === null || v.fim >= v.inicio;
const FORA_DE_ORDEM = "O fim não pode ser antes do início.";

export const NovoValeSchema = z
  .object({ colaboradorId: id("Escolha o colaborador."), tipoId: id("Escolha o tipo de vale."), ...campos }, "Envie os dados do vale.")
  .refine(emOrdem, FORA_DE_ORDEM);

// Na edição a pessoa e o tipo não mudam: se estiverem errados, exclui e cria outro
export const EdicaoValeSchema = z.object(campos, "Envie os dados do vale.").refine(emOrdem, FORA_DE_ORDEM);

export type NovoVale = z.infer<typeof NovoValeSchema>;
export type EdicaoVale = z.infer<typeof EdicaoValeSchema>;

// ?colaboradorId=3, obrigatório
export const FiltroValeSchema = z.object({ colaboradorId: IdSchema });
