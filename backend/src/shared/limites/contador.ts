import { createHmac } from "node:crypto";
import { setImmediate as proximaVolta } from "node:timers/promises";
import type { RequestHandler } from "express";
import type { ClientRateLimitInfo, Options, Store } from "express-rate-limit";
import { env } from "../../config/env.js";
import { pool } from "../database/pool.js";
import { descreverErro } from "../errors/descrever-erro.js";
import { emSegundoPlano } from "../tarefas/segundo-plano.js";

// Vagas sendo devolvidas neste momento
const devolucoes = new Set<Promise<unknown>>();

// Guarda a contagem de um limite no banco, para valer em todas as instâncias da API.
// O relógio usado é sempre o do banco. O nome separa um limite do outro
export class ContadorNoBanco implements Store {
  readonly prefix: string;
  private janelaMs = 0;

  constructor(nome: string) {
    this.prefix = `${nome}:`;
  }

  // A biblioteca chama ao montar o limite
  init({ windowMs }: Options): void {
    this.janelaMs = windowMs;
  }

  // Soma 1 e devolve o total. Num comando só: pedidos simultâneos não se perdem
  async increment(chave: string): Promise<ClientRateLimitInfo> {
    const { rows } = await pool.query<{ total: number; expiraEm: Date }>(
      `INSERT INTO "LimiteTentativa" AS l (chave, total, "expiraEm")
       VALUES ($1, 1, now() + $2 * interval '1 millisecond')
       ON CONFLICT (chave) DO UPDATE SET
         total = CASE WHEN l."expiraEm" > now() THEN l.total + 1 ELSE 1 END,
         "expiraEm" = CASE WHEN l."expiraEm" > now() THEN l."expiraEm" ELSE excluded."expiraEm" END
       RETURNING total, "expiraEm"`,
      [this.codigo(chave), this.janelaMs],
    );
    const { total, expiraEm } = rows[0]!;
    if (total === 1) this.limparVencidas();
    return { totalHits: total, resetTime: expiraEm };
  }

  // Devolve a vaga de quem acertou
  async decrement(chave: string): Promise<void> {
    const devolucao = pool.query(
      `UPDATE "LimiteTentativa" SET total = total - 1 WHERE chave = $1 AND total > 0 AND "expiraEm" > now()`,
      [this.codigo(chave)],
    );
    devolucoes.add(devolucao);
    try {
      await devolucao;
    } finally {
      devolucoes.delete(devolucao);
    }
  }

  async resetKey(chave: string): Promise<void> {
    await pool.query(`DELETE FROM "LimiteTentativa" WHERE chave = $1`, [this.codigo(chave)]);
  }

  // A chave tem e-mail e IP: vai para o banco só um código, que não dá para desfazer
  private codigo(chave: string): string {
    return this.prefix + createHmac("sha256", env.JWT_SECRET).update(chave).digest("hex");
  }

  // Aproveita uma contagem nova para apagar as velhas. SKIP LOCKED: não espera por ninguém
  private limparVencidas(): void {
    emSegundoPlano(
      pool
        .query(
          `DELETE FROM "LimiteTentativa" WHERE chave IN
             (SELECT chave FROM "LimiteTentativa" WHERE "expiraEm" < now() LIMIT 500 FOR UPDATE SKIP LOCKED)`,
        )
        .catch((erro) => console.error("Falha ao limpar os limites vencidos:", descreverErro(erro))),
    );
  }
}

// A vaga só é devolvida depois da resposta, quando a hospedagem serverless já pode congelar
// a função. Este middleware vem antes dos limites e pede para ela esperar a devolução
export const esperarDevolucao: RequestHandler = (_req, res, next) => {
  const fim = new Promise<void>((resolver) => res.once("close", () => resolver()));
  // Uma volta a mais: a biblioteca começa a devolver logo depois do fim da resposta
  emSegundoPlano(fim.then(() => proximaVolta()).then(() => Promise.allSettled(devolucoes)));
  next();
};
