import type { Pagina, Paginacao } from "../../../shared/validation/paginacao.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import type { UsuarioInput } from "../dto/usuario.dto.js";

// Usuário como a API devolve: sem hash de senha nem versão de sessão
export interface Usuario {
  id: number;
  email: string;
  perfil: Perfil;
  ativo: boolean;
  criadoEm: Date;
  convitePendente: boolean; // ainda não criou a senha
  colaborador: { id: number; nome: string } | null;
}

export interface Acesso {
  acao: "LOGIN" | "LOGIN_FALHOU" | "LOGOUT" | "TOKEN_REUTILIZADO";
  criadoEm: Date;
  ip: string | null;
  motivo: string | null; // por que o login falhou
}

// Regras que o service decide com o que o repository lê dentro da transação.
// Se lançar erro, nada é gravado
export interface RegrasUsuario {
  // false = quem está alterando deixou de ser um ADMIN ativo
  autor(continuaAdmin: boolean): void;
  // donoId: usuário já ligado ao colaborador; undefined = o colaborador não existe
  vinculo(donoId: number | null | undefined, usuarioId: number | null): void;
}

export interface IUsuarioGestaoRepository {
  listar(paginacao: Paginacao): Promise<{ itens: Usuario[]; total: number }>;
  buscarPorId(id: number): Promise<Usuario | null>;
  criar(dados: UsuarioInput, autorId: number, regras: RegrasUsuario): Promise<Usuario>;
  editar(id: number, dados: UsuarioInput, autorId: number, regras: RegrasUsuario): Promise<Usuario | null>; // null = não existe
  alterarStatus(id: number, ativo: boolean, autorId: number, regras: RegrasUsuario): Promise<Usuario | null>;
  registrarConvite(usuarioId: number, autorId: number): Promise<void>;
  listarAcessos(usuarioId: number, paginacao: Paginacao): Promise<{ itens: Acesso[]; total: number }>;
}

export interface IUsuarioService {
  listar(filtro: unknown): Promise<Pagina<Usuario>>;
  buscarPorId(id: unknown): Promise<Usuario>;
  // conviteEnviado false: o usuário foi criado, mas o e-mail falhou
  criar(dados: unknown, autorId: number): Promise<Usuario & { conviteEnviado: boolean }>;
  editar(id: unknown, dados: unknown, autorId: number): Promise<Usuario>;
  alterarStatus(id: unknown, dados: unknown, autorId: number): Promise<Usuario>;
  reenviarConvite(id: unknown, autorId: number): Promise<void>;
  listarAcessos(id: unknown, filtro: unknown): Promise<Pagina<Acesso>>;
}
