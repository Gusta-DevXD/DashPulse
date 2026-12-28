import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { pool } from "../../src/shared/database/pool.js";
import { aguardarTarefas, definirEsperaExterna } from "../../src/shared/tarefas/segundo-plano.js";
import { criarUsuario, limparBanco, SENHA, subirApi, type Api } from "./ajuda.js";

// Duas APIs no mesmo banco, como duas instâncias da hospedagem
let apis: Api[];
beforeEach(async () => {
  await limparBanco();
  apis = [await subirApi(), await subirApi()];
});
afterEach(() => {
  definirEsperaExterna(undefined);
  apis.forEach((api) => api.fechar());
});
after(() => pool.end());

const entrar = (api: Api, email: string, senha = SENHA) =>
  api.pedir("/api/auth/login", { metodo: "POST", corpo: { email, senha } });
const contagens = async () => {
  await aguardarTarefas();
  return (await pool.query<{ chave: string; total: number }>(`SELECT chave, total FROM "LimiteTentativa"`)).rows;
};

describe("limite de tentativas entre instâncias", () => {
  it("soma as falhas de todas as instâncias", async () => {
    const { email } = await criarUsuario("RH");
    for (let i = 0; i < 5; i++) assert.equal((await entrar(apis[i % 2]!, email, "errada-123")).status, 401);

    for (const api of apis) assert.equal((await entrar(api, email)).status, 429);
  });

  it("devolve a vaga do login certo, e a hospedagem espera por isso", async (t) => {
    const { email } = await criarUsuario("RH");
    // Devolução lenta: sem ninguém esperando por ela, a conferência abaixo acharia a vaga ocupada
    const consultar = pool.query.bind(pool) as (...dados: unknown[]) => Promise<unknown>;
    t.mock.method(pool, "query", async (...dados: unknown[]) => {
      if (String(dados[0]).startsWith('UPDATE "LimiteTentativa"')) await esperar(200);
      return consultar(...dados);
    });
    const tarefas: Promise<unknown>[] = [];
    definirEsperaExterna((tarefa) => tarefas.push(tarefa));

    assert.equal((await entrar(apis[0]!, email)).status, 200);
    await Promise.all(tarefas); // só o que a hospedagem recebeu, sem o aguardarTarefas

    const { rows } = await pool.query<{ total: number }>(`SELECT total FROM "LimiteTentativa"`);
    assert.deepEqual(rows.map((r) => r.total), [0, 0, 0]); // por conta e IP, por IP e por conta
  });

  it("não guarda o e-mail nem o IP", async () => {
    await entrar(apis[0]!, "ninguem@empresa.com", "errada-123");

    const linhas = await contagens();
    assert.equal(linhas.length, 3);
    for (const { chave } of linhas) assert.match(chave, /^[\w-]+:[0-9a-f]{64}$/);
  });

  it("recomeça quando a janela vence e apaga as contagens velhas", async () => {
    const { email } = await criarUsuario("RH");
    for (let i = 0; i < 5; i++) await entrar(apis[0]!, email, "errada-123");
    await entrar(apis[0]!, "outra@empresa.com", "errada-123");
    assert.equal((await entrar(apis[0]!, email)).status, 429);
    await aguardarTarefas();

    await pool.query(`UPDATE "LimiteTentativa" SET "expiraEm" = now() - interval '1 second'`);
    assert.equal((await entrar(apis[1]!, email)).status, 200);
    assert.equal((await contagens()).length, 3); // sobraram só as deste login
  });
});
