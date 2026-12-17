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
  versaoSessao: number; // precisa ser igual à do token
}

// O que interessa de dentro do token. O perfil fica de fora: ele vem do banco
export interface TokenPayload {
  id: number;
  versao: number; // versaoSessao do usuário quando o token foi emitido
}

/**
 * Interface de repositório de usuário (ISP - Interface Segregation Principle).
 * Apenas os métodos necessários para autenticação.
 */
export interface IUsuarioRepository {
  buscarPorEmail(email: string): Promise<UsuarioRepositoryData | null>;
  buscarPorId(id: number): Promise<UsuarioAutenticado | null>;
  // Invalida todos os tokens do usuário. A ação vai para a auditoria
  encerrarSessoes(id: number, ip: string | undefined, acao?: "LOGOUT" | "TOKEN_REUTILIZADO"): Promise<void>;
  // Auditoria do login. Só para e-mail que existe: não há usuário a quem ligar os outros
  registrarAcesso(usuarioId: number, acao: "LOGIN" | "LOGIN_FALHOU", detalhes: Record<string, unknown>): Promise<void>;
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
  versaoSessao: number;
}

/**
 * Interface de serviço de autenticação (DIP - Dependency Inversion Principle).
 */
export interface IAuthService {
  autenticar(dados: LoginInput, ip: string | undefined): Promise<SessaoAberta>;
  renovar(refreshToken: string | undefined, ip: string | undefined): Promise<SessaoAberta>;
  logout(usuarioId: number, ip: string | undefined): Promise<void>;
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
  gerarToken(payload: { id: number; email: string; perfil: string; versao: number }): string;
  verificarToken(token: string): TokenPayload;
}

// Resultado do login e da renovação. O refreshToken vai no cookie, não no corpo
export type SessaoAberta = LoginOutput & { refreshToken: string };

// Sessão de refresh a gravar
export interface NovaSessao {
  usuarioId: number;
  tokenHash: string;
  versaoSessao: number;
  expiraEm: Date;
}

// Sessão encontrada, com os dados atuais do dono
export interface SessaoComUsuario {
  id: number;
  usuarioId: number;
  versaoSessao: number; // versão na emissão do token
  expiraEm: Date;
  usadoEm: Date | null;
  email: string;
  perfil: Perfil;
  ativo: boolean;
  versaoAtual: number; // versão do usuário agora
}

export interface ISessaoRepository {
  criar(sessao: NovaSessao): Promise<void>;
  buscarPorHash(tokenHash: string): Promise<SessaoComUsuario | null>;
  rotacionar(idAntigo: number, nova: NovaSessao): Promise<boolean>;
}

export interface IRefreshTokenProvider {
  gerar(): string;
  gerarHash(token: string): string;
}
