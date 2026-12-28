import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { configurarSsl, problemaDoBanco } from "../../src/shared/database/ssl.js";

describe("configuração de SSL do banco", () => {
  it("sem certificado, não liga o SSL", () => {
    assert.equal(configurarSsl(undefined), undefined);
  });

  it("com certificado, confere o servidor", () => {
    const ssl = configurarSsl("-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----");
    assert.equal(ssl?.rejectUnauthorized, true);
    assert.match(String(ssl?.ca), /BEGIN CERTIFICATE/);
  });

  it("transforma o \\n escrito em quebra de linha", () => {
    const ssl = configurarSsl("-----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----");
    assert.equal(ssl?.ca, "-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----");
  });
});

describe("conexão com o banco sem criptografia", () => {
  const url = (servidor: string, extra = "") => `postgresql://u:s@${servidor}:5432/gestao${extra}`;
  const CA = "-----BEGIN CERTIFICATE-----";

  it("aceita banco no próprio computador e banco de fora com certificado", () => {
    for (const servidor of ["localhost", "127.0.0.1", "[::1]"]) {
      assert.equal(problemaDoBanco(url(servidor), undefined, false), null, servidor);
    }
    assert.equal(problemaDoBanco(url("db.empresa.com"), CA, false), null);
  });

  it("recusa banco de fora sem certificado, também disfarçado de local", () => {
    assert.equal(problemaDoBanco(url("db.empresa.com"), undefined, false)?.campo, "DATABASE_CA");
    assert.equal(problemaDoBanco(url("localhost.empresa.com"), undefined, false)?.campo, "DATABASE_CA");
    assert.equal(problemaDoBanco(url("localhost", "?host=db.empresa.com"), undefined, false)?.campo, "DATABASE_CA");
  });

  it("aceita sem certificado quando a rede é privada e isso foi dito", () => {
    assert.equal(problemaDoBanco(url("db"), undefined, true), null);
  });

  it("recusa opção de SSL no endereço, que passaria por cima do certificado", () => {
    for (const extra of ["?sslmode=disable", "?sslmode=no-verify", "?ssl=0"]) {
      assert.equal(problemaDoBanco(url("db.empresa.com", extra), CA, false)?.campo, "DATABASE_URL", extra);
    }
  });
});
