import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { aguardarTarefas, definirEsperaExterna, emSegundoPlano } from "../../src/shared/tarefas/segundo-plano.js";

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

  it("entrega a tarefa à espera externa, se ela existir", async () => {
    const entregues: Promise<unknown>[] = [];
    definirEsperaExterna((tarefa) => entregues.push(tarefa));
    try {
      const tarefa = esperar(5);
      emSegundoPlano(tarefa);
      assert.deepEqual(entregues, [tarefa]);
    } finally {
      definirEsperaExterna(undefined);
    }
    await aguardarTarefas();
  });

  it("sem espera externa, segue funcionando", async () => {
    const entregues: Promise<unknown>[] = [];
    definirEsperaExterna((tarefa) => entregues.push(tarefa));
    definirEsperaExterna(undefined);
    emSegundoPlano(esperar(5));
    assert.equal(entregues.length, 0);
    await aguardarTarefas();
  });
});
