import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { aguardarTarefas, emSegundoPlano } from "../../src/shared/tarefas/segundo-plano.js";

describe("tarefas em segundo plano", () => {
  it("espera todas terminarem, mesmo que uma falhe", async () => {
    const feitas: string[] = [];
    emSegundoPlano(esperar(30).then(() => feitas.push("lenta")));
    emSegundoPlano(
      esperar(10)
        .then(() => Promise.reject(new Error("falhou")))
        .catch(() => feitas.push("com erro")),
    );

    await aguardarTarefas();
    assert.deepEqual(feitas, ["com erro", "lenta"]);
  });
});
