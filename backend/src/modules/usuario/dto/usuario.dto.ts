import { z } from "zod";
import { PERFIS } from "../../auth/interfaces/auth.interfaces.js";

// O que o ADMIN envia para criar ou editar um usuário. A senha nunca vem por aqui
export const UsuarioSchema = z.object(
  {
    // Gravado em minúsculas: o login busca o e-mail exato
    email: z
      .string("Informe o e-mail.")
      .trim()
      .toLowerCase()
      .max(254, "E-mail muito longo.")
      .pipe(z.email("E-mail inválido.")),
    perfil: z.enum(PERFIS, "Perfil inválido."),
    // Opcional: liga o usuário ao cadastro dele em colaboradores
    colaboradorId: z
      .number("Colaborador inválido.")
      .int("Colaborador inválido.")
      .positive("Colaborador inválido.")
      .max(2147483647, "Colaborador inválido.")
      .nullish()
      .transform((valor) => valor ?? null),
  },
  "Envie os dados do usuário.",
);

export type UsuarioInput = z.infer<typeof UsuarioSchema>;
