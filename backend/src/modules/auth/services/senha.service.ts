import { AppError } from "../../../shared/errors/app-error.js";
import type { EnviadorEmail } from "../../../shared/email/enviador.js";
import { emSegundoPlano } from "../../../shared/tarefas/segundo-plano.js";
import { DefinirSenhaSchema, EsqueciSenhaSchema, TrocarSenhaSchema } from "../dto/senha.dto.js";
import type {
  IHashProvider,
  IRefreshTokenProvider,
  ISenhaRepository,
  ISenhaService,
  SessaoAberta,
} from "../interfaces/auth.interfaces.js";
import { horasDoLink, type LinkSenha } from "../providers/link-senha.provider.js";
import type { AuthService } from "./auth.service.js";

const linkInvalido = () => new AppError(400, "LINK_INVALIDO", "Link inválido ou expirado. Peça um novo.");

// Criar, redefinir e trocar senha
export class SenhaService implements ISenhaService {
  constructor(
    private readonly senhaRepository: ISenhaRepository,
    private readonly hashProvider: IHashProvider,
    private readonly tokenAleatorio: IRefreshTokenProvider,
    private readonly links: LinkSenha,
    private readonly email: EnviadorEmail,
    private readonly sessoes: Pick<AuthService, "abrirSessao">,
  ) {}

  // Não espera o envio: o tempo de resposta não pode revelar se o e-mail existe
  pedirRedefinicao(dados: unknown, ip: string | undefined): void {
    const resultado = EsqueciSenhaSchema.safeParse(dados);
    if (!resultado.success) throw new AppError(400, "VALIDACAO_INVALIDA", "Informe um e-mail válido.");

    emSegundoPlano(
      this.enviarRedefinicao(resultado.data.email, ip).catch((erro) =>
        console.error("Falha ao enviar o link de senha:", erro instanceof Error ? erro.message : erro),
      ),
    );
  }

  private async enviarRedefinicao(email: string, ip: string | undefined): Promise<void> {
    const usuario = await this.senhaRepository.buscarPorEmail(email);
    if (!usuario?.ativo) return;

    const link = await this.links.criar(usuario.id, horasDoLink(false));
    await this.senhaRepository.registrarPedido(usuario.id, ip);
    await this.email.enviar({
      para: usuario.email,
      assunto: "DashPulse: redefinição de senha",
      texto: `Para criar uma nova senha, abra o link abaixo. Ele vale por 1 hora e só uma vez.\n\n${link}\n\nSe você não pediu, ignore este e-mail: sua senha continua a mesma.`,
    });
  }

  // Pelo link do e-mail, sem estar logado
  async definir(dados: unknown, ip: string | undefined): Promise<void> {
    const resultado = DefinirSenhaSchema.safeParse(dados);
    if (!resultado.success) throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);

    const { token, novaSenha } = resultado.data;
    const hash = await this.hashProvider.gerarHash(novaSenha);
    if (!(await this.senhaRepository.definirPeloLink(this.tokenAleatorio.gerarHash(token), hash, ip))) {
      throw linkInvalido();
    }
  }

  // Logado. Senha atual errada é 400, e não 401: o front renovaria a sessão à toa
  async trocar(usuarioId: number, dados: unknown, ip: string | undefined): Promise<SessaoAberta> {
    const resultado = TrocarSenhaSchema.safeParse(dados);
    if (!resultado.success) throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    const { senhaAtual, novaSenha } = resultado.data;

    const usuario = await this.senhaRepository.buscarPorId(usuarioId);
    if (!usuario?.senhaHash || !(await this.hashProvider.comparar(senhaAtual, usuario.senhaHash))) {
      throw new AppError(400, "SENHA_ATUAL_INCORRETA", "A senha atual está incorreta.");
    }
    if (senhaAtual === novaSenha) {
      throw new AppError(400, "SENHA_REPETIDA", "A nova senha deve ser diferente da atual.");
    }

    const hash = await this.hashProvider.gerarHash(novaSenha);
    const versaoSessao = await this.senhaRepository.trocar(usuarioId, usuario.versaoSessao, hash, ip);
    if (versaoSessao === null) throw new AppError(409, "SESSAO_ALTERADA", "Sua conta mudou. Entre novamente.");

    return this.sessoes.abrirSessao({ ...usuario, versaoSessao });
  }
}
