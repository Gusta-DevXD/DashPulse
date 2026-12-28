import { z } from "zod";

// O desafio volta como a API o entregou. Sem ele, só resta entrar de novo
const desafio = z.string("Entre novamente.").min(1, "Entre novamente.").max(100, "Entre novamente.");

export const ConferirCodigoSchema = z.object(
  {
    desafio,
    // Aceita "123 456", como alguns programas de e-mail copiam
    codigo: z
      .string("Informe o código.")
      .transform((valor) => valor.replace(/\s/g, ""))
      .pipe(z.string().regex(/^\d{6}$/, "O código tem 6 números.")),
    lembrar: z.boolean("Informe se é para lembrar deste aparelho.").default(false),
  },
  "Envie o código.",
);

export const ReenviarCodigoSchema = z.object({ desafio }, "Entre novamente.");

export const OpcaoCodigoSchema = z.object(
  {
    ativo: z.boolean("Informe se o código deve ser pedido."),
    senhaAtual: z.string("Informe a senha atual.").min(1, "Informe a senha atual."),
  },
  "Envie a opção e a senha atual.",
);
