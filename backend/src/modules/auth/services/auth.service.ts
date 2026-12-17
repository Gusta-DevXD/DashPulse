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
import { AppError } from "../../../shared/errors/app-error.js";

/**
 * Erro específico do processo de autenticação.
 */
export class AuthError extends AppError {
  constructor(codigo: string, message: string) {
    super(codigo === "VALIDACAO_INVALIDA" ? 400 : 401, codigo, message);
    this.name = "AuthError";
  }
}

/**
 * Serviço responsável pela autenticação dos usuários.
 */
export class AuthService implements IAuthService {
  private hashFicticio?: Promise<string>;

  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly hashProvider: IHashProvider,
    private readonly tokenProvider: ITokenProvider
  ) {}

  /**
   * Valida as credenciais e gera o token de acesso.
   */
  // O ip vai para a auditoria
  async autenticar(dados: LoginInput, ip: string | undefined): Promise<LoginOutput> {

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

    // 4. Validar a senha. Compara mesmo sem usuário, para o tempo de
    // resposta não revelar se o e-mail existe.
    this.hashFicticio ??= this.hashProvider.gerarHash("senha-ficticia");
    const hash = usuario?.senhaHash ?? (await this.hashFicticio);
    const senhaValida = await this.hashProvider.comparar(senha, hash);

    if (usuario && !senhaValida) {
      await this.usuarioRepository.registrarAcesso(usuario.id, "LOGIN_FALHOU", { ip, motivo: "SENHA" });
    }
    if (!usuario || !senhaValida) {
      throw new AuthError(
        "CREDENCIAIS_INVALIDAS",
        "E-mail ou senha inválidos."
      );
    }

    // 5. Verificar se o usuário está ativo (só depois da senha correta).
    if (!usuario.ativo) {
      await this.usuarioRepository.registrarAcesso(usuario.id, "LOGIN_FALHOU", { ip, motivo: "INATIVO" });
      throw new AuthError(
        "USUARIO_INATIVO",
        "Usuário inativo. Entre em contato com o administrador."
      );
    }

    // 6. Gerar o token JWT.
    const accessToken = this.tokenProvider.gerarToken({
      id: usuario.id,
      email: usuario.email,
      perfil: usuario.perfil,
      versao: usuario.versaoSessao,
    });

    await this.usuarioRepository.registrarAcesso(usuario.id, "LOGIN", { ip });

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

  // Encerra todas as sessões do usuário logado
  async logout(usuarioId: number, ip: string | undefined): Promise<void> {
    await this.usuarioRepository.encerrarSessoes(usuarioId, ip);
  }
}
