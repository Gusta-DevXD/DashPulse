import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DefinirSenhaSchema, TrocarSenhaSchema } from "../../src/modules/auth/dto/senha.dto.js";
import { senhaComum } from "../../src/shared/regras/senha-comum.js";

describe("senha comum", () => {
  it("reconhece palavras conhecidas, com número, símbolo, acento ou letra trocada", () => {
    for (const senha of [
      "password", "Senha123", "senha@2026", "SENHA!@#", "senh@123", "P@ssw0rd1", "$enha2026!", "Admin1234", "admin@123",
      "Mudar123", "Flamengo10", "DashPulse1", "bemvindo1", "Trocár123",
    ]) {
      assert.equal(senhaComum(senha), true, senha);
    }
  });

  it("reconhece só números, sequência do teclado e repetição", () => {
    for (const senha of ["12345678", "01011990", "52998224725", "11111111", "qwertyuiop", "1q2w3e4r", "abcd1234", "aaaaaaaa", "abcabcabc"]) {
      assert.equal(senhaComum(senha), true, senha);
    }
  });

  it("aceita frase e senha sem relação com a lista, mesmo com uma palavra dela no meio", () => {
    for (const senha of ["cavalo bateria grampo", "senha-nova-1", "minha senha do rh", "tr0peiro-azul", "Xk9mPq2v", "administradora-lua"]) {
      assert.equal(senhaComum(senha), false, senha);
    }
  });

  it("vale para criar e para trocar a senha", () => {
    const recusa = { success: false };
    assert.partialDeepStrictEqual(DefinirSenhaSchema.safeParse({ token: "x", novaSenha: "Senha123" }), recusa);
    assert.partialDeepStrictEqual(TrocarSenhaSchema.safeParse({ senhaAtual: "x", novaSenha: "Senha123" }), recusa);
    // A senha atual pode ser comum: é justamente quem precisa trocar
    assert.equal(TrocarSenhaSchema.safeParse({ senhaAtual: "Senha123", novaSenha: "cavalo bateria" }).success, true);
  });
});
