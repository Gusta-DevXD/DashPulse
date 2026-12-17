import { z } from "zod";

// O id chega da URL como texto, então é convertido para número.
// O máximo é o limite do int do Postgres: acima dele daria erro 500
export const IdSchema = z.coerce
  .number("Id inválido.")
  .int("Id inválido.")
  .positive("Id inválido.")
  .max(2147483647, "Id inválido.");
