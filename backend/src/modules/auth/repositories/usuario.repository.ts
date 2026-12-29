import type { IUsuarioRepository, UsuarioAutenticado, UsuarioRepositoryData } from "../interfaces/auth.interfaces.js";
// Pool compartilhado, já com tempo limite e tratamento de queda
import { pool } from "../../../shared/database/pool.js";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import { esquecerAparelhos } from "../../../shared/database/usuarios.js";

/**
 * Repositório de usuário (SRP - Single Responsibility Principle).
 * Responsável por acessar dados de usuário no banco via pg (node-postgres).
 * Usado temporariamente enquanto o Prisma 8 Client não está disponível.
 */
export class UsuarioRepository implements IUsuarioRepository {
  /**
   * Busca um usuário pelo e-mail no banco de dados.
   * @param email - E-mail do usuário
   * @returns Dados do usuário ou null se não encontrado
   */
  async buscarPorEmail(email: string): Promise<UsuarioRepositoryData | null> {
    const result = await pool.query(
      `SELECT id, email, "senhaHash", perfil, ativo, "versaoSessao", "pedirCodigo" FROM "Usuario" WHERE email = $1`,
      [email]
    );

    if (result.rows.length === 0) return null;

    const usuario = result.rows[0];
    return {
      id: usuario.id,
      email: usuario.email,
      senhaHash: usuario.senhaHash,
      perfil: usuario.perfil,
      ativo: usuario.ativo,
      versaoSessao: usuario.versaoSessao,
      pedirCodigo: usuario.pedirCodigo,
    };
  }

  // Busca pelo id que veio no token. O SELECT não traz o senhaHash, aqui não precisa
  async buscarPorId(id: number): Promise<UsuarioAutenticado | null> {
    const result = await pool.query<UsuarioAutenticado>(
      `SELECT id, email, perfil, ativo, "versaoSessao" FROM "Usuario" WHERE id = $1`,
      [id]
    );

    // Nenhuma linha = o usuário não existe (ex: foi apagado depois de logar)
    return result.rows[0] ?? null;
  }

  // Soma 1 na versão: os tokens emitidos antes deixam de valer, em todos os dispositivos
  async encerrarSessoes(
    id: number,
    ip: string | undefined,
    acao: "LOGOUT" | "TOKEN_REUTILIZADO" = "LOGOUT",
  ): Promise<void> {
    await emTransacao(async (client) => {
      await client.query(`UPDATE "Usuario" SET "versaoSessao" = "versaoSessao" + 1 WHERE id = $1`, [id]);
      // Token copiado: quem copiou pode ter levado também o cookie do aparelho
      if (acao === "TOKEN_REUTILIZADO") await esquecerAparelhos(client, id);
      await registrarAuditoria(client, { usuarioId: id, acao, entidade: "Usuario", entidadeId: id, detalhes: { ip } });
    });
  }

  async registrarAcesso(usuarioId: number, acao: "LOGIN" | "LOGIN_FALHOU", detalhes: Record<string, unknown>): Promise<void> {
    await registrarAuditoria(pool, { usuarioId, acao, entidade: "Usuario", entidadeId: usuarioId, detalhes });
  }
}
