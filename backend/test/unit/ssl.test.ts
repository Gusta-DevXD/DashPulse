import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { configurarSsl } from "../../src/shared/database/ssl.js";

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
