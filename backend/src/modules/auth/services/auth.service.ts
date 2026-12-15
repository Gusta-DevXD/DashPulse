import type {
  IAuthService,
  IHashProvider,
  ITokenProvider,
  IUsuarioRepository,
} from "../interfaces/auth.interfaces";
import type { LoginInput, LoginOutput } from "../dto/login.dto";
import { LoginSchema } from "../dto/login.dto";

/**
 * Erro de negócio de autenticação.
 */
export class AuthError extends Error {
  constructor(public codigo: string, message: string) {
    super(message);
    this.name = "AuthError";
  }
}

/**
 * Serviço de autenticação (SRP, OCP, DIP).
 * - SRP: responsável apenas pelo fluxo de autenticação.
 * - OCP: aberto para extensão via injeção de dependências, fechado para modificação.
 * - DIP: depende de interfaces (abstrações), não de implementações concretas.
 */
export class AuthService implements IAuthService {
  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly hashProvider: IHashProvider,
    private readonly tokenProvider: ITokenProvider,
  ) {}

  async autenticar(dados: LoginInput): Promise<LoginOutput> {
    // 1. Validação de entrada com Zod (SRP: validação isolada no DTO)
    const resultado = LoginSchema.safeParse(dados);
    if (!resultado.success) {
      throw new AuthError("VALIDACAO_INVALIDA", "Dados de entrada inválidos");
    }

    const { email, senha } = resultado.data;

    // 2. Buscar usuário no banco (repositório)
    const usuario = await this.usuarioRepository.buscarPorEmail(email);
    if (!usuario) {
      throw new AuthError("CREDENCIAIS_INVALIDAS", "E-mail ou senha inválidos");
    }

    if (!usuario.ativo) {
      throw new AuthError("USUARIO_INATIVO", "Usuário inativo. Entre em contato com o administrador.");
    }

    // 3. Comparar senha (provedor de hash)
    const senhaValida = await this.hashProvider.comparar(senha, usuario.senhaHash);
    if (!senhaValida) {
      throw new AuthError("CREDENCIAIS_INVALIDAS", "E-mail ou senha inválidos");
    }

    // 4. Gerar token JWT (provedor de token)
    const accessToken = this.tokenProvider.gerarToken({
      id: usuario.id,
      email: usuario.email,
      perfil: usuario.perfil,
    });

    return {
      accessToken,
      usuario: {
        id: usuario.id,
        email: usuario.email,
        perfil: usuario.perfil,
      },
    };
  }
}
