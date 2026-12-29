import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import { esquecerAparelhos } from "../../../shared/database/usuarios.js";
import type { ISenhaRepository, UsuarioComSenha } from "../interfaces/auth.interfaces.js";

const SELECIONAR = `SELECT id, email, "senhaHash", perfil, ativo, "versaoSessao" FROM "Usuario"`;

export class SenhaRepository implements ISenhaRepository {
  async buscarPorEmail(email: string): Promise<UsuarioComSenha | null> {
    const result = await pool.query<UsuarioComSenha>(`${SELECIONAR} WHERE email = $1`, [email]);
    return result.rows[0] ?? null;
  }

  async buscarPorId(id: number): Promise<UsuarioComSenha | null> {
    const result = await pool.query<UsuarioComSenha>(`${SELECIONAR} WHERE id = $1`, [id]);
    return result.rows[0] ?? null;
  }

  // Só o link mais novo vale
  async criarLink(usuarioId: number, tokenHash: string, expiraEm: Date): Promise<void> {
    await emTransacao(async (client) => {
      await client.query(`DELETE FROM "TokenSenha" WHERE "usuarioId" = $1`, [usuarioId]);
      await client.query(`INSERT INTO "TokenSenha" ("usuarioId", "tokenHash", "expiraEm") VALUES ($1, $2, $3)`, [
        usuarioId, tokenHash, expiraEm,
      ]);
    });
  }

  // A própria auditoria serve de contador
  async registrarPedido(usuarioId: number, ip: string | undefined, limite: number): Promise<boolean> {
    return emTransacao(async (client) => {
      // Trava o usuário: dois pedidos juntos não passam os dois pela última vaga
      await client.query(`SELECT 1 FROM "Usuario" WHERE id = $1 FOR UPDATE`, [usuarioId]);
      const { rows } = await client.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM "LogAuditoria"
          WHERE "usuarioId" = $1 AND acao = 'PEDIR_SENHA' AND "criadoEm" > now() - interval '24 hours'`,
        [usuarioId],
      );
      if (rows[0]!.total >= limite) return false;

      await registrarAuditoria(client, { usuarioId, acao: "PEDIR_SENHA", entidade: "Usuario", entidadeId: usuarioId, detalhes: { ip } });
      return true;
    });
  }

  async definirPeloLink(tokenHash: string, senhaHash: string, ip: string | undefined): Promise<boolean> {
    return emTransacao(async (client) => {
      // Apagar e devolver no mesmo comando: dois pedidos juntos não usam o mesmo link
      // A data vem da API, que foi quem calculou o vencimento
      const usado = await client.query<{ usuarioId: number }>(
        `DELETE FROM "TokenSenha" t USING "Usuario" u
          WHERE t."usuarioId" = u.id AND u.ativo AND t."tokenHash" = $1 AND t."expiraEm" > $2
      RETURNING t."usuarioId"`,
        [tokenHash, new Date()],
      );
      const usuarioId = usado.rows[0]?.usuarioId;
      if (usuarioId === undefined) return false;

      // A versão nova derruba as sessões abertas
      await client.query(
        `UPDATE "Usuario" SET "senhaHash" = $2, "versaoSessao" = "versaoSessao" + 1 WHERE id = $1`,
        [usuarioId, senhaHash],
      );
      await esquecerAparelhos(client, usuarioId);
      await registrarAuditoria(client, { usuarioId, acao: "DEFINIR_SENHA", entidade: "Usuario", entidadeId: usuarioId, detalhes: { ip } });
      return true;
    });
  }

  async trocar(usuarioId: number, versaoSessao: number, senhaHash: string, ip: string | undefined): Promise<number | null> {
    return emTransacao(async (client) => {
      const result = await client.query<{ versaoSessao: number }>(
        `UPDATE "Usuario" SET "senhaHash" = $3, "versaoSessao" = "versaoSessao" + 1
          WHERE id = $1 AND "versaoSessao" = $2 AND ativo
      RETURNING "versaoSessao"`,
        [usuarioId, versaoSessao, senhaHash],
      );
      const nova = result.rows[0]?.versaoSessao;
      if (nova === undefined) return null;

      // Um link pedido antes não pode desfazer a troca
      await client.query(`DELETE FROM "TokenSenha" WHERE "usuarioId" = $1`, [usuarioId]);
      await esquecerAparelhos(client, usuarioId);
      await registrarAuditoria(client, { usuarioId, acao: "TROCAR_SENHA", entidade: "Usuario", entidadeId: usuarioId, detalhes: { ip } });
      return nova;
    });
  }
}
