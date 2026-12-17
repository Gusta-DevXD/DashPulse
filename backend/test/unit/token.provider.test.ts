import assert from "node:assert/strict";
import { describe, it } from "node:test";
import JWT from "jsonwebtoken";
import { TokenProvider } from "../../src/modules/auth/providers/token.provider.js";

const SEGREDO = "segredo-so-para-os-testes-com-32-caracteres";
const provedor = new TokenProvider(SEGREDO);
const PAYLOAD = { id: 1, email: "ana@empresa.com", perfil: "RH", versao: 2 };
const INVALIDO = { status: 401, codigo: "TOKEN_INVALIDO" };

describe("TokenProvider", () => {
  it("gera um token de 15 minutos que ele mesmo aceita", () => {
    const token = provedor.gerarToken(PAYLOAD);
    const { iat, exp } = JWT.decode(token) as { iat: number; exp: number };

    assert.equal(exp - iat, 15 * 60);
    assert.deepEqual(provedor.verificarToken(token), { id: 1, versao: 2 });
  });

  it("recusa token expirado, de outro segredo ou malformado", () => {
    const expirado = new TokenProvider(SEGREDO, "-1s").gerarToken(PAYLOAD);
    const deOutro = new TokenProvider(`${SEGREDO}-outro`).gerarToken(PAYLOAD);

    for (const token of [expirado, deOutro, "abc"]) {
      assert.throws(() => provedor.verificarToken(token), INVALIDO);
    }
  });

  it("recusa outro algoritmo e token sem assinatura", () => {
    const dados = { id: 1, v: 2 };
    const hs512 = JWT.sign(dados, SEGREDO, { algorithm: "HS512", expiresIn: "15m" });
    const semAssinatura = JWT.sign(dados, "", { algorithm: "none", expiresIn: "15m" });

    assert.throws(() => provedor.verificarToken(hs512), INVALIDO);
    assert.throws(() => provedor.verificarToken(semAssinatura), INVALIDO);
  });

  it("recusa token sem expiração ou sem versão", () => {
    assert.throws(() => provedor.verificarToken(JWT.sign({ id: 1, v: 2 }, SEGREDO)), INVALIDO);
    assert.throws(() => provedor.verificarToken(JWT.sign({ id: 1 }, SEGREDO, { expiresIn: "15m" })), INVALIDO);
  });
});
