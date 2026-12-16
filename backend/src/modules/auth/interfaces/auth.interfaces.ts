import type { LoginInput, LoginOutput } from "../dto/login.dto.js";

// Os 5 perfis do sistema (mesmos valores do enum Perfil no schema.prisma)
export const PERFIS = ["ADMIN", "FINANCEIRO", "RH", "GESTOR", "FUNCIONARIO"] as const;
export type Perfil = (typeof PERFIS)[number];

// Usuário usado nas rotas protegidas. Não tem senhaHash de propósito
export interface UsuarioAutenticado {
  id: number;
  email: string;
  perfil: Perfil;
  ativo: boolean;
}

// O que interessa de dentro do token. O perfil fica de fora: ele vem do banco
export interface TokenPayload {
  id: number;
}

/**
 * Interface de repositório de usuário (ISP - Interface Segregation Principle).
 * Apenas os métodos necessários para autenticação.
 */
export interface IUsuarioRepository {
  buscarPorEmail(email: string): Promise<UsuarioRepositoryData | null>;
  buscarPorId(id: number): Promise<UsuarioAutenticado | null>;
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
  verificarToken(token: string): TokenPayload;
}
