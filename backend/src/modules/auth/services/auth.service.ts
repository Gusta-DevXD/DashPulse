import type {
  IAuthService,
  IHashProvider,
  ITokenProvider,
  IUsuarioRepository,
} from "../interfaces/auth.interfaces.js";

import type {
  LoginInput,
  LoginOutput,
} from "../dto/login.dto.js";

import { LoginSchema } from "../dto/login.dto.js";

/**
 * Erro específico do processo de autenticação.
 */
export class AuthError extends Error {
  constructor(
    public readonly codigo: string,
    message: string
  ) {
    super(message);
    this.name = "AuthError";
  }
}

/**
 * Serviço responsável pela autenticação dos usuários.
 */
export class AuthService implements IAuthService {
  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly hashProvider: IHashProvider,
    private readonly tokenProvider: ITokenProvider
  ) {}

  /**
   * Valida as credenciais e gera o token de acesso.
   */
  async autenticar(dados: LoginInput): Promise<LoginOutput> {

    // 1. Validar os dados recebidos.
    const resultado = LoginSchema.safeParse(dados);

    if (!resultado.success) {
      throw new AuthError(
        "VALIDACAO_INVALIDA",
        "Dados de entrada inválidos."
      );
    }

    // 2. Normalizar o email.
    const email = resultado.data.email.trim().toLowerCase();
    const senha = resultado.data.senha;

    // 3. Buscar o usuário.
    const usuario = await this.usuarioRepository.buscarPorEmail(email);

    if (!usuario) {
      throw new AuthError(
        "CREDENCIAIS_INVALIDAS",
        "E-mail ou senha inválidos."
      );
    }

    // 4. Verificar se o usuário está ativo.
    if (!usuario.ativo) {
      throw new AuthError(
        "USUARIO_INATIVO",
        "Usuário inativo. Entre em contato com o administrador."
      );
    }

    // 5. Validar a senha.
    const senhaValida = await this.hashProvider.comparar(
      senha,
      usuario.senhaHash
    );

    if (!senhaValida) {
      throw new AuthError(
        "CREDENCIAIS_INVALIDAS",
        "E-mail ou senha inválidos."
      );
    }

    // 6. Gerar o token JWT.
    const accessToken = this.tokenProvider.gerarToken({
      id: usuario.id,
      email: usuario.email,
      perfil: usuario.perfil,
    });

    // 7. Retornar os dados da autenticação.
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
