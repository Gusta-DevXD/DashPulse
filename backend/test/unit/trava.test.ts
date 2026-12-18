import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { urlDeTeste } from "../trava.js";

const LOCAL = "postgresql://gestao:x@localhost:5432";

describe("trava do banco de teste", () => {
  it("aceita banco local terminado em _teste", () => {
    assert.equal(urlDeTeste(`${LOCAL}/gestao_teste`).pathname, "/gestao_teste");
  });

  it("recusa o banco de verdade, outro servidor e parâmetros", () => {
    const perigosas = [
      undefined,
      `${LOCAL}/gestao`,
      "postgresql://gestao:x@db.empresa.com/gestao_teste",
      `${LOCAL}/gestao_teste?host=db.empresa.com`,
    ];
    for (const url of perigosas) assert.throws(() => urlDeTeste(url), /apagam o banco/);
  });
});
