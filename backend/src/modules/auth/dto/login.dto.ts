import { z } from "zod";

/**
 * DTO de entrada para autenticação (login).
 * Validação de entrada isolada seguindo SRP e ISP.
 */
export const LoginSchema = z.object({
  // Tira os espaços e passa para minúsculas antes de validar o formato
  email: z.string().trim().toLowerCase().email({ message: "E-mail inválido" }),
  senha: z.string().min(6, { message: "Senha deve ter no mínimo 6 caracteres" }),
});

export type LoginInput = z.infer<typeof LoginSchema>;

/**
 * DTO de saída da autenticação (token + dados do usuário).
 */
export const LoginOutputSchema = z.object({
  accessToken: z.string(),
  usuario: z.object({
    id: z.number(),
    email: z.string(),
    perfil: z.string(),
  }),
});

export type LoginOutput = z.infer<typeof LoginOutputSchema>;

/**
 * Erro de validação padronizado.
 */
export interface AuthValidationError {
  campo: string;
  mensagem: string;
}
