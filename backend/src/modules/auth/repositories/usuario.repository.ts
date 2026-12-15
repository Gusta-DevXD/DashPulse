import type { IUsuarioRepository, UsuarioRepositoryData } from "../interfaces/auth.interfaces";

/**
 * Repositório de usuário (SRP - Single Responsibility Principle).
 * Responsável por acessar dados de usuário no banco.
 * Implementação preparada para Prisma. Como o Prisma 8 utiliza API baseada
 * em contrato (gerada via `prisma contract emit`), a instância do cliente
 * deve ser injetada ou configurada conforme a versão instalada.
 */
export class UsuarioRepository implements IUsuarioRepository {
  /**
   * Busca um usuário pelo e-mail no banco de dados.
   * @param email - E-mail do usuário
   * @returns Dados do usuário ou null se não encontrado
   */
  async buscarPorEmail(email: string): Promise<UsuarioRepositoryData | null> {
    // Implementação conectada ao banco via Prisma.
    // Exemplo com Prisma Client (ajuste conforme sua versão do Prisma):
    //
    // const prisma = new PrismaClient();
    // const usuario = await prisma.usuario.findUnique({
    //   where: { email },
    //   select: { id: true, email: true, senhaHash: true, perfil: true, ativo: true },
    // });
    //
    // if (!usuario) return null;
    // return { id: usuario.id, email: usuario.email, senhaHash: usuario.senhaHash, perfil: usuario.perfil, ativo: usuario.ativo };

    // Retorna null enquanto a conexão real com o banco não estiver configurada.
    return null;
  }
}
