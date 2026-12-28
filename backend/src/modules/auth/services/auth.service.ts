import type {
  IAuthService,
  IHashProvider,
  IRefreshTokenProvider,
  ISessaoRepository,
  ITokenProvider,
  IUsuarioRepository,
  LerAparelho,
  SessaoAberta,
} from "../interfaces/auth.interfaces.js";
import type { EtapaCodigo, ISegundoFatorService } from "../interfaces/segundo-fator.interfaces.js";

import type { LoginInput } from "../dto/login.dto.js";

import { LoginSchema } from "../dto/login.dto.js";
import { AppError } from "../../../shared/errors/app-error.js";
import { descreverErro } from "../../../shared/errors/descrever-erro.js";
import { precisaDeCodigo } from "../../../shared/regras/segundo-fator.js";
import { emSegundoPlano } from "../../../shared/tarefas/segundo-plano.js";

/**
 * Erro específico do processo de autenticação.
 */
export class AuthError extends AppError {
  constructor(codigo: string, message: string) {
    super(codigo === "VALIDACAO_INVALIDA" ? 400 : 401, codigo, message);
    this.name = "AuthError";
  }
}

export type UsuarioDaSessao = { id: number; email: string; perfil: string; versaoSessao: number };

export const DURACAO_SESSAO_MS = 7 * 24 * 60 * 60 * 1000; // refresh token: 7 dias
const DURACAO_MAXIMA_MS = 30 * 24 * 60 * 60 * 1000; // depois do login, por mais que renove
// Duas abas podem renovar quase juntas. Reuso dentro deste prazo não é tratado como roubo
const TOLERANCIA_REUSO_MS = 10_000;

// Mesma resposta para qualquer motivo, pra não dar pista
const sessaoInvalida = () =>
  new AuthError("SESSAO_INVALIDA", "Sessão inválida ou expirada. Faça login novamente.");

/**
 * Serviço responsável pela autenticação dos usuários.
 */
export class AuthService implements IAuthService {
  private hashFicticio?: Promise<string>;

  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly hashProvider: IHashProvider,
    private readonly tokenProvider: ITokenProvider,
    private readonly sessaoRepository: ISessaoRepository,
    private readonly refreshTokenProvider: IRefreshTokenProvider,
    private readonly segundoFator: Pick<ISegundoFatorService, "iniciar" | "aparelhoLembrado" | "conferir">,
  ) {}

  /**
   * Valida as credenciais e abre a sessão, ou envia o código por e-mail e espera por ele.
   */
  // O ip vai para a auditoria
  async autenticar(
    dados: LoginInput, ip: string | undefined, lerAparelho: LerAparelho = () => undefined,
  ): Promise<SessaoAberta | EtapaCodigo> {

    // 1. Validar os dados recebidos.
    const resultado = LoginSchema.safeParse(dados);

    if (!resultado.success) {
      throw new AuthError(
        "VALIDACAO_INVALIDA",
        "Dados de entrada inválidos."
      );
    }

    // 2. O e-mail já chega normalizado pelo schema.
    const { email, senha } = resultado.data;

    // 3. Buscar o usuário.
    const usuario = await this.usuarioRepository.buscarPorEmail(email);

    // 4. Validar a senha. Compara mesmo sem usuário, para o tempo de
    // resposta não revelar se o e-mail existe.
    // O hash fictício é criado no primeiro login, qualquer que seja o e-mail.
    const hashFicticio = await (this.hashFicticio ??= this.hashProvider.gerarHash("senha-ficticia"));
    const senhaValida = await this.hashProvider.comparar(senha, usuario?.senhaHash ?? hashFicticio);

    // Sem senha criada (convite pendente) nunca entra, nem acertando a senha fictícia
    const confere = senhaValida && usuario?.senhaHash != null;

    if (usuario && !confere) this.registrarFalha(usuario.id, ip, "SENHA");
    if (!usuario || !confere) {
      throw new AuthError(
        "CREDENCIAIS_INVALIDAS",
        "E-mail ou senha inválidos."
      );
    }

    // 5. Verificar se o usuário está ativo (só depois da senha correta).
    if (!usuario.ativo) {
      this.registrarFalha(usuario.id, ip, "INATIVO");
      throw new AuthError(
        "USUARIO_INATIVO",
        "Usuário inativo. Entre em contato com o administrador."
      );
    }

    // 6. Se a conta pede o código e o aparelho não está lembrado, a sessão ainda não abre.
    const pedeCodigo = precisaDeCodigo(usuario.perfil, usuario.pedirCodigo);
    if (pedeCodigo && !(await this.segundoFator.aparelhoLembrado(usuario.id, lerAparelho(usuario.id)))) {
      return this.segundoFator.iniciar(usuario, ip);
    }

    // 7. Abrir a sessão e gerar os tokens. A auditoria mostra quando o código foi dispensado.
    const aberta = await this.abrirSessao(usuario);
    await this.usuarioRepository.registrarAcesso(usuario.id, "LOGIN", { ip, ...(pedeCodigo ? { confirmacao: "APARELHO" } : {}) });

    // 8. Retornar os dados da autenticação.
    return aberta;
  }

  // Segunda etapa do login: com o código certo, abre a sessão
  async confirmarCodigo(dados: unknown, ip: string | undefined) {
    const { usuario, aparelho } = await this.segundoFator.conferir(dados, ip);
    const sessao = await this.abrirSessao(usuario);
    await this.usuarioRepository.registrarAcesso(usuario.id, "LOGIN", { ip, confirmacao: "CODIGO" });
    return { sessao, aparelho };
  }

  // Não espera a gravação: ela só existe para e-mail cadastrado e mudaria o tempo de resposta
  private registrarFalha(usuarioId: number, ip: string | undefined, motivo: "SENHA" | "INATIVO"): void {
    emSegundoPlano(
      this.usuarioRepository
        .registrarAcesso(usuarioId, "LOGIN_FALHOU", { ip, motivo })
        .catch((erro) => console.error("Falha ao registrar a tentativa de login:", descreverErro(erro))),
    );
  }

  // Usada pelo login e pela troca de senha, que mantém a pessoa conectada
  async abrirSessao({ id, email, perfil, versaoSessao }: UsuarioDaSessao): Promise<SessaoAberta> {
    const { refreshToken, sessao } = this.novaSessao(id, versaoSessao);
    await this.sessaoRepository.criar(sessao);
    const accessToken = this.tokenProvider.gerarToken({ id, email, perfil, versao: versaoSessao });
    return { accessToken, refreshToken, usuario: { id, email, perfil } };
  }

  // Troca um refresh token válido por um par novo
  async renovar(refreshToken: string | undefined, ip: string | undefined): Promise<SessaoAberta> {
    if (!refreshToken) throw sessaoInvalida();

    const atual = await this.sessaoRepository.buscarPorHash(this.refreshTokenProvider.gerarHash(refreshToken));
    if (!atual) throw sessaoInvalida();

    // Usuário desativado, ou sessão encerrada depois da emissão (logout, troca de senha)
    if (!atual.ativo || atual.versaoSessao !== atual.versaoAtual) throw sessaoInvalida();
    if (atual.expiraEm.getTime() <= Date.now()) throw sessaoInvalida();

    if (atual.usadoEm) {
      // Token já gasto reaparecendo depois do prazo: alguém tem uma cópia. Derruba tudo
      if (Date.now() - atual.usadoEm.getTime() > TOLERANCIA_REUSO_MS) {
        await this.usuarioRepository.encerrarSessoes(atual.usuarioId, ip, "TOKEN_REUTILIZADO");
      }
      throw sessaoInvalida();
    }

    const nova = this.novaSessao(atual.usuarioId, atual.versaoAtual, atual.iniciadaEm);
    // false: outra requisição gastou este token entre a busca e agora
    if (!(await this.sessaoRepository.rotacionar(atual.id, nova.sessao))) throw sessaoInvalida();

    const usuario = { id: atual.usuarioId, email: atual.email, perfil: atual.perfil };
    const accessToken = this.tokenProvider.gerarToken({ ...usuario, versao: atual.versaoAtual });
    return { accessToken, refreshToken: nova.refreshToken, usuario };
  }

  // Gera o token (vai para o cliente) e a linha com o hash (vai para o banco)
  private novaSessao(usuarioId: number, versaoSessao: number, iniciadaEm = new Date()) {
    const refreshToken = this.refreshTokenProvider.gerar();
    const tokenHash = this.refreshTokenProvider.gerarHash(refreshToken);
    // 7 dias a partir de agora, sem passar de 30 desde o login
    const expiraEm = new Date(Math.min(Date.now() + DURACAO_SESSAO_MS, iniciadaEm.getTime() + DURACAO_MAXIMA_MS));
    return { refreshToken, sessao: { usuarioId, tokenHash, versaoSessao, expiraEm, iniciadaEm } };
  }

  // Encerra todas as sessões do usuário logado
  async logout(usuarioId: number, ip: string | undefined): Promise<void> {
    await this.usuarioRepository.encerrarSessoes(usuarioId, ip);
  }
}
