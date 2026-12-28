import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gerarCodigo, hashDoCodigo, precisaDeCodigo } from "../../src/shared/regras/segundo-fator.js";

const SEGREDO = "segredo-so-deste-teste";

describe("segundo fator", () => {
  it("é obrigatório para quem vê dados restritos, mesmo com a opção desligada", () => {
    for (const perfil of ["ADMIN", "RH", "FINANCEIRO"] as const) {
      assert.equal(precisaDeCodigo(perfil, false), true, perfil);
      assert.equal(precisaDeCodigo(perfil, true), true, perfil);
    }
  });

  it("nos outros perfis, vale a escolha da pessoa", () => {
    for (const perfil of ["GESTOR", "FUNCIONARIO"] as const) {
      assert.equal(precisaDeCodigo(perfil, false), false, perfil);
      assert.equal(precisaDeCodigo(perfil, true), true, perfil);
    }
  });

  it("o código tem sempre 6 dígitos, inclusive quando o número é pequeno", () => {
    const codigos = Array.from({ length: 5000 }, gerarCodigo);
    for (const codigo of codigos) assert.match(codigo, /^\d{6}$/);
    // Em 5000 sorteios, um em cada dez começa com zero
    assert.ok(codigos.some((codigo) => codigo.startsWith("0")));
    assert.ok(new Set(codigos).size > 4900, "códigos repetidos demais");
  });

  it("o hash muda com o código, com o login e com o segredo, e não mostra o código", () => {
    const hash = hashDoCodigo("123456", "login-a", SEGREDO);
    assert.equal(hashDoCodigo("123456", "login-a", SEGREDO), hash);
    assert.notEqual(hashDoCodigo("123457", "login-a", SEGREDO), hash);
    assert.notEqual(hashDoCodigo("123456", "login-b", SEGREDO), hash);
    assert.notEqual(hashDoCodigo("123456", "login-a", "outro-segredo"), hash);
    assert.match(hash, /^[0-9a-f]{64}$/);
  });
});
