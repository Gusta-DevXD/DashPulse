import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { ISessaoRepository, NovaSessao, SessaoComUsuario } from "../interfaces/auth.interfaces.js";

const INSERIR = `INSERT INTO "SessaoRefresh" ("usuarioId", "tokenHash", "versaoSessao", "expiraEm", "iniciadaEm") VALUES ($1, $2, $3, $4, $5)`;
const valores = (s: NovaSessao) => [s.usuarioId, s.tokenHash, s.versaoSessao, s.expiraEm, s.iniciadaEm];

export class SessaoRepository implements ISessaoRepository {
  // Grava a sessão do login e aproveita para apagar as vencidas do mesmo usuário
  async criar(sessao: NovaSessao): Promise<void> {
    await pool.query(`DELETE FROM "SessaoRefresh" WHERE "usuarioId" = $1 AND "expiraEm" < now()`, [sessao.usuarioId]);
    await pool.query(INSERIR, valores(sessao));
  }

  // Traz junto os dados atuais do usuário. "versaoSessao" é a da emissão do token;
  // "versaoAtual" é a que o usuário tem agora
  async buscarPorHash(tokenHash: string): Promise<SessaoComUsuario | null> {
    const result = await pool.query<SessaoComUsuario>(
      `SELECT s.id, s."usuarioId", s."versaoSessao", s."expiraEm", s."iniciadaEm", s."usadoEm",
              u.email, u.perfil, u.ativo, u."versaoSessao" AS "versaoAtual"
         FROM "SessaoRefresh" s JOIN "Usuario" u ON u.id = s."usuarioId"
        WHERE s."tokenHash" = $1`,
      [tokenHash],
    );
    return result.rows[0] ?? null;
  }

  // Gasta a sessão antiga e cria a nova. Devolve false se outra requisição gastou antes
  async rotacionar(idAntigo: number, nova: NovaSessao): Promise<boolean> {
    return emTransacao(async (client) => {
      // O "usadoEm IS NULL" garante que só uma de duas renovações simultâneas vence
      // A data vem da API, que é quem a compara depois (o relógio do banco pode divergir)
      const marcada = await client.query(
        `UPDATE "SessaoRefresh" SET "usadoEm" = $2 WHERE id = $1 AND "usadoEm" IS NULL`,
        [idAntigo, new Date()],
      );
      if (marcada.rowCount === 0) return false;

      await client.query(INSERIR, valores(nova));
      return true;
    });
  }
}
