import type { EnviadorEmail } from "../../../shared/email/enviador.js";
import { AppError } from "../../../shared/errors/app-error.js";
import { descreverErro } from "../../../shared/errors/descrever-erro.js";
import { EXIGE_SEGUNDO_FATOR } from "../../../shared/regras/acesso.js";
import {
  DURACAO_APARELHO_MS, DURACAO_CODIGO_MS, gerarCodigo, hashDoCodigo, precisaDeCodigo,
} from "../../../shared/regras/segundo-fator.js";
import { ConferirCodigoSchema, OpcaoCodigoSchema, ReenviarCodigoSchema } from "../dto/segundo-fator.dto.js";
import type { IHashProvider, IRefreshTokenProvider } from "../interfaces/auth.interfaces.js";
import type {
  ContaDaOpcao, ContaDoLogin, EtapaCodigo, ISegundoFatorRepository, ISegundoFatorService, OpcaoCodigo,
} from "../interfaces/segundo-fator.interfaces.js";

const invalido = (mensagem: string) => new AppError(400, "VALIDACAO_INVALIDA", mensagem);
const encerrado = () => new AppError(401, "CODIGO_ENCERRADO", "Este código não vale mais. Entre novamente para receber outro.");
const bloqueado = () =>
  new AppError(429, "MUITOS_CODIGOS", "Muitos códigos pedidos ou errados nesta conta. Tente mais tarde ou crie outra senha em \"Esqueci a senha\".");

// Código enviado por e-mail depois da senha (RF45)
export class SegundoFatorService implements ISegundoFatorService {
  constructor(
    private readonly repositorio: ISegundoFatorRepository,
    private readonly aleatorio: IRefreshTokenProvider, // gera o desafio e o token do aparelho
    private readonly hashProvider: Pick<IHashProvider, "comparar">,
    private readonly email: EnviadorEmail,
    private readonly segredo: string,
  ) {}

  // Chamado pelo login, com a senha já conferida
  async iniciar(conta: ContaDoLogin, ip: string | undefined): Promise<EtapaCodigo> {
    const desafio = this.aleatorio.gerar();
    const { codigo, novo } = this.novoCodigo(this.aleatorio.gerarHash(desafio));
    if (!(await this.repositorio.criarCodigo(conta, novo, ip))) throw bloqueado();
    return { etapa: "CODIGO", desafio, enviado: await this.enviar(conta.email, codigo) };
  }

  async aparelhoLembrado(usuarioId: number, token: string | undefined): Promise<boolean> {
    return !!token && this.repositorio.aparelhoValido(usuarioId, this.aleatorio.gerarHash(token));
  }

  async conferir(dados: unknown, ip: string | undefined): Promise<{ usuario: ContaDoLogin; aparelho: string | null }> {
    const lido = ConferirCodigoSchema.safeParse(dados);
    if (!lido.success) throw invalido(lido.error.issues[0]!.message);
    const { desafio, codigo, lembrar } = lido.data;

    const aparelho = lembrar ? this.aleatorio.gerar() : null;
    const desafioHash = this.aleatorio.gerarHash(desafio);
    const resultado = await this.repositorio.conferir(
      desafioHash,
      hashDoCodigo(codigo, desafioHash, this.segredo),
      aparelho === null
        ? null
        : { tokenHash: this.aleatorio.gerarHash(aparelho), expiraEm: new Date(Date.now() + DURACAO_APARELHO_MS) },
      ip,
    );
    if (resultado.situacao === "CERTO") return { usuario: resultado.usuario, aparelho };
    if (resultado.situacao === "BLOQUEADO") throw bloqueado();
    if (resultado.situacao === "ENCERRADO") throw encerrado();
    // 400, e não 401: o login continua aberto e a pessoa pode tentar de novo
    throw new AppError(400, "CODIGO_INCORRETO", "Código incorreto. Confira o e-mail mais recente.");
  }

  async reenviar(dados: unknown, ip: string | undefined): Promise<{ enviado: boolean }> {
    const lido = ReenviarCodigoSchema.safeParse(dados);
    if (!lido.success) throw invalido(lido.error.issues[0]!.message);

    const { codigo, novo } = this.novoCodigo(this.aleatorio.gerarHash(lido.data.desafio));
    const resultado = await this.repositorio.trocarCodigo(novo, ip);
    if (resultado.situacao !== "TROCADO") throw resultado.situacao === "BLOQUEADO" ? bloqueado() : encerrado();
    return { enviado: await this.enviar(resultado.usuario.email, codigo) };
  }

  async opcao(usuarioId: number): Promise<OpcaoCodigo> {
    return this.montarOpcao(await this.buscarOpcao(usuarioId));
  }

  // Pede a senha: quem pegar uma sessão aberta não desliga a proteção
  async mudarOpcao(usuarioId: number, dados: unknown, ip: string | undefined): Promise<OpcaoCodigo> {
    const lido = OpcaoCodigoSchema.safeParse(dados);
    if (!lido.success) throw invalido(lido.error.issues[0]!.message);
    const { ativo, senhaAtual } = lido.data;

    const conta = await this.buscarOpcao(usuarioId);
    if (EXIGE_SEGUNDO_FATOR.includes(conta.perfil)) {
      throw new AppError(409, "CODIGO_OBRIGATORIO", "No seu perfil, o código é sempre pedido.");
    }
    if (!conta.senhaHash || !(await this.hashProvider.comparar(senhaAtual, conta.senhaHash))) {
      throw new AppError(400, "SENHA_ATUAL_INCORRETA", "A senha atual está incorreta.");
    }
    await this.repositorio.mudarOpcao(usuarioId, ativo, ip);
    return this.montarOpcao({ ...conta, pedirCodigo: ativo });
  }

  private async buscarOpcao(usuarioId: number): Promise<ContaDaOpcao> {
    const conta = await this.repositorio.buscarOpcao(usuarioId);
    if (!conta) throw new AppError(404, "USUARIO_NAO_ENCONTRADO", "Usuário não encontrado.");
    return conta;
  }

  private montarOpcao({ perfil, pedirCodigo }: ContaDaOpcao): OpcaoCodigo {
    return { obrigatorio: EXIGE_SEGUNDO_FATOR.includes(perfil), ativo: precisaDeCodigo(perfil, pedirCodigo) };
  }

  private novoCodigo(desafioHash: string) {
    const codigo = gerarCodigo();
    const codigoHash = hashDoCodigo(codigo, desafioHash, this.segredo);
    return { codigo, novo: { desafioHash, codigoHash, expiraEm: new Date(Date.now() + DURACAO_CODIGO_MS) } };
  }

  // Espera o envio, para a tela poder avisar que falhou. O código não vai no assunto,
  // que aparece na tela bloqueada do celular
  private async enviar(para: string, codigo: string): Promise<boolean> {
    try {
      await this.email.enviar({
        para,
        assunto: "DashPulse: código para entrar",
        texto: `Seu código para entrar é ${codigo}. Ele vale por ${DURACAO_CODIGO_MS / 60_000} minutos e só uma vez.\n\nNão passe este código a ninguém. Se não foi você, troque sua senha: alguém a conhece.`,
      });
      return true;
    } catch (erro) {
      console.error("Falha ao enviar o código de login:", descreverErro(erro));
      return false;
    }
  }
}
