import type { LoginInput, LoginOutput } from "../dto/login.dto.js";

/**
 * Interface de repositório de usuário (ISP - Interface Segregation Principle).
 * Apenas os métodos necessários para autenticação.
 */
export interface IUsuarioRepository {
  buscarPorEmail(email: string): Promise<UsuarioRepositoryData | null>;
}

/**
 * Dados retornados pelo repositório (SRP - Single Responsibility Principle).
 */
export interface UsuarioRepositoryData {
  id: number;
  email: string;
  senhaHash: string;
  perfil: string;
  ativo: boolean;
}

/**
 * Interface de serviço de autenticação (DIP - Dependency Inversion Principle).
 */
export interface IAuthService {
  autenticar(dados: LoginInput): Promise<LoginOutput>;
}

/**
 * Interface de provedor de hash de senha (ISP).
 */
export interface IHashProvider {
  comparar(senha: string, hash: string): Promise<boolean>;
  gerarHash(senha: string): Promise<string>;
}

/**
 * Interface de provedor de token JWT (ISP).
 */
export interface ITokenProvider {
  gerarToken(payload: { id: number; email: string; perfil: string }): string;
}
