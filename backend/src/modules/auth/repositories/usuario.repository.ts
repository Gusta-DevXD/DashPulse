import type { IUsuarioRepository, UsuarioRepositoryData } from "../interfaces/auth.interfaces";

/**
 * Repositório de usuário (SRP - Single Responsibility Principle).
 *
 * Implementação base para acesso a dados de usuário.
 * A camada de persistência concreta (Prisma 8 client, banco, etc.) deve ser
 * injetada aqui, respeitando o DIP (Dependency Inversion Principle).
 */
export class UsuarioRepository implements IUsuarioRepository {
  async buscarPorEmail(email: string): Promise<UsuarioRepositoryData | null> {
    // Implementação concreta deve ser injetada via construtor ou substituição de classe.
    // Retorna null por padrão até que o provedor de dados seja conectado.
    return null;
  }
}
