import { z } from "zod";
import { hojeNoBrasil } from "../regras/datas.js";

// Mês em AAAA-MM, como chega na URL (?mes=2026-12). Sem o parâmetro, o mês atual.
// Dois "mes" na URL viram uma lista, que o z.string recusa
export const mes = z
  .string("Informe o mês no formato AAAA-MM.")
  .regex(/^(19|2\d)\d{2}-(0[1-9]|1[0-2])$/, "Informe o mês no formato AAAA-MM, a partir de 1900.")
  .default(() => hojeNoBrasil().slice(0, 7));
