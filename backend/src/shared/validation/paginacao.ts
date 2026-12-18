import { z } from "zod";

// Inteiro positivo vindo da URL. O regex barra "1.5", "-1", "1e3" e listas (?pagina=1&pagina=2)
const inteiroDaUrl = (mensagem: string, maximo: number) =>
  z
    .string(mensagem)
    .regex(/^\d{1,7}$/, mensagem)
    .transform(Number)
    .refine((n) => n >= 1 && n <= maximo, mensagem);

// ?pagina=2&porPagina=20
export const PaginacaoSchema = z.object({
  pagina: inteiroDaUrl("A página deve ser um número a partir de 1.", 1_000_000).default(1),
  porPagina: inteiroDaUrl("porPagina deve ser um número de 1 a 100.", 100).default(50),
});

export type Paginacao = z.infer<typeof PaginacaoSchema>;

// Uma página da listagem; total conta todos os registros
export interface Pagina<T> {
  itens: T[];
  pagina: number;
  porPagina: number;
  total: number;
}
