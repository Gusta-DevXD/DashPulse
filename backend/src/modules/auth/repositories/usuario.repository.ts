import { Pool } from "pg";
import type { IUsuarioRepository, UsuarioRepositoryData } from "../interfaces/auth.interfaces.js";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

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
      `SELECT id, email, "senhaHash", perfil, ativo FROM "Usuario" WHERE email = $1`,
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
    };
  }
}
