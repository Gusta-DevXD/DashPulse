import { z } from "zod";

// Data sem hora, em AAAA-MM-DD. O mínimo barra o ano 0000, que o banco recusaria com erro 500
export const data = (campo: string) =>
  z.iso
    .date(`Informe ${campo} no formato AAAA-MM-DD.`)
    .refine((valor) => valor >= "1900-01-01", `Informe ${campo} a partir de 1900.`);

// Data que pode faltar: ausente ou null vira null
export const dataOpcional = (campo: string) =>
  data(campo).nullish().transform((valor) => valor ?? null);
