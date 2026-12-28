import { z } from "zod";
import { senhaComum } from "../../../shared/regras/senha-comum.js";

// Sem regras de "uma maiúscula, um símbolo": tamanho protege mais.
// O bcrypt só lê os primeiros 72 bytes, então mais que isso é recusado
const novaSenha = z
  .string("Informe a nova senha.")
  .min(8, "A senha deve ter pelo menos 8 caracteres.")
  .refine((senha) => Buffer.byteLength(senha) <= 72, "A senha é longa demais.")
  .refine((senha) => !senhaComum(senha), "Esta senha é fácil de adivinhar. Use uma frase ou palavras sem relação entre si.");

export const EsqueciSenhaSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

export const DefinirSenhaSchema = z.object(
  { token: z.string("Link inválido.").min(1, "Link inválido."), novaSenha },
  "Envie o token e a nova senha.",
);

export const TrocarSenhaSchema = z.object(
  { senhaAtual: z.string("Informe a senha atual.").min(1, "Informe a senha atual."), novaSenha },
  "Envie a senha atual e a nova.",
);
