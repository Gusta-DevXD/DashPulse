import type { IRefreshTokenProvider, ISenhaRepository } from "../interfaces/auth.interfaces.js";

const HORA_MS = 60 * 60 * 1000;

// Convite (ainda sem senha) vale 48 horas; redefinição, 1 hora
export const horasDoLink = (convitePendente: boolean) => (convitePendente ? 48 : 1);

// Cria o link de senha. Usado pelo "esqueci a senha", pelo convite e pelo comando do admin
export class LinkSenha {
  constructor(
    private readonly senhaRepository: Pick<ISenhaRepository, "criarLink">,
    private readonly tokenAleatorio: IRefreshTokenProvider,
    private readonly appUrl: string,
  ) {}

  // O endereço vem da configuração, nunca do cabeçalho Host. O "#" não vai para o servidor
  async criar(usuarioId: number, horas: number): Promise<string> {
    const token = this.tokenAleatorio.gerar();
    const expiraEm = new Date(Date.now() + horas * HORA_MS);
    await this.senhaRepository.criarLink(usuarioId, this.tokenAleatorio.gerarHash(token), expiraEm);
    return `${this.appUrl.replace(/\/+$/, "")}/definir-senha#token=${token}`;
  }
}
