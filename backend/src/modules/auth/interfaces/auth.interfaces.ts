import type { LoginInput, LoginOutput } from "../dto/login.dto.js";
import type { EtapaCodigo } from "./segundo-fator.interfaces.js";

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
  senhaHash: string | null; // null: convite ainda não aceito
  perfil: Perfil;
  ativo: boolean;
  versaoSessao: number;
  pedirCodigo: boolean; // escolha da pessoa; nos perfis obrigatórios não conta
}

/**
 * Interface de serviço de autenticação (DIP - Dependency Inversion Principle).
 */
export interface IAuthService {
  // lerAparelho: devolve o cookie do aparelho lembrado por aquele usuário
  autenticar(dados: LoginInput, ip: string | undefined, lerAparelho?: LerAparelho): Promise<SessaoAberta | EtapaCodigo>;
  // aparelho: token para o cookie, ou null se não é para lembrar
  confirmarCodigo(dados: unknown, ip: string | undefined): Promise<{ sessao: SessaoAberta; aparelho: string | null }>;
  renovar(refreshToken: string | undefined, ip: string | undefined): Promise<SessaoAberta>;
  logout(usuarioId: number, ip: string | undefined): Promise<void>;
}

export type LerAparelho = (usuarioId: number) => string | undefined;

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

// Dados do usuário para as operações de senha
export interface UsuarioComSenha {
  id: number;
  email: string;
  senhaHash: string | null;
  perfil: Perfil;
  ativo: boolean;
  versaoSessao: number;
}

export interface ISenhaRepository {
  buscarPorEmail(email: string): Promise<UsuarioComSenha | null>;
  buscarPorId(id: number): Promise<UsuarioComSenha | null>;
  // Apaga os links anteriores do usuário e grava o novo
  criarLink(usuarioId: number, tokenHash: string, expiraEm: Date): Promise<void>;
  // Anota o pedido de link. false = a conta já fez "limite" pedidos nas últimas 24 horas
  registrarPedido(usuarioId: number, ip: string | undefined, limite: number): Promise<boolean>;
  // Gasta o link e grava a senha. false = link inexistente, vencido ou de usuário inativo
  definirPeloLink(tokenHash: string, senhaHash: string, ip: string | undefined): Promise<boolean>;
  // Devolve a nova versaoSessao; null = a versão mudou enquanto a senha era trocada
  trocar(usuarioId: number, versaoSessao: number, senhaHash: string, ip: string | undefined): Promise<number | null>;
}

export interface ISenhaService {
  pedirRedefinicao(dados: unknown, ip: string | undefined): void;
  definir(dados: unknown, ip: string | undefined): Promise<void>;
  trocar(usuarioId: number, dados: unknown, ip: string | undefined): Promise<SessaoAberta>;
}

// Resultado do login e da renovação. O refreshToken vai no cookie, não no corpo
export type SessaoAberta = LoginOutput & { refreshToken: string };

// Sessão de refresh a gravar
export interface NovaSessao {
  usuarioId: number;
  tokenHash: string;
  versaoSessao: number;
  expiraEm: Date;
  iniciadaEm: Date; // quando a pessoa entrou; não muda na renovação
}

// Sessão encontrada, com os dados atuais do dono
export interface SessaoComUsuario {
  id: number;
  usuarioId: number;
  versaoSessao: number; // versão na emissão do token
  expiraEm: Date;
  iniciadaEm: Date;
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
