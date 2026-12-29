import type { Perfil } from "./auth.interfaces.js";

// Quem acertou a senha e ainda precisa do código
export interface ContaDoLogin {
  id: number;
  email: string;
  perfil: Perfil;
  versaoSessao: number;
}

// Resposta do login quando falta o código. enviado = false: o e-mail falhou,
// mas o login continua aberto para reenviar ou usar o comando do terminal
export interface EtapaCodigo {
  etapa: "CODIGO";
  desafio: string;
  enviado: boolean;
}

export interface NovoCodigo {
  desafioHash: string;
  codigoHash: string;
  expiraEm: Date;
}

export interface NovoAparelho {
  tokenHash: string;
  expiraEm: Date;
}

// ENCERRADO: vencido, já usado, com erros demais ou de antes de a conta mudar
// BLOQUEADO: a conta passou do limite de códigos errados ou de envios
export type Conferencia =
  | { situacao: "CERTO"; usuario: ContaDoLogin }
  | { situacao: "ERRADO" | "ENCERRADO" | "BLOQUEADO" };

export type Reenvio = { situacao: "TROCADO"; usuario: ContaDoLogin } | { situacao: "ENCERRADO" | "BLOQUEADO" };

export interface ContaDaOpcao {
  perfil: Perfil;
  senhaHash: string | null;
  pedirCodigo: boolean;
}

export interface ISegundoFatorRepository {
  // false = a conta passou de um dos limites
  criarCodigo(conta: ContaDoLogin, novo: NovoCodigo, ip: string | undefined): Promise<boolean>;
  trocarCodigo(novo: NovoCodigo, ip: string | undefined): Promise<Reenvio>;
  // No acerto, gasta o código e grava o aparelho (null = não lembrar)
  conferir(desafioHash: string, codigoHash: string, aparelho: NovoAparelho | null, ip: string | undefined): Promise<Conferencia>;
  aparelhoValido(usuarioId: number, tokenHash: string): Promise<boolean>;
  buscarOpcao(usuarioId: number): Promise<ContaDaOpcao | null>;
  mudarOpcao(usuarioId: number, ativo: boolean, ip: string | undefined): Promise<void>;
}

export interface OpcaoCodigo {
  obrigatorio: boolean; // o perfil não deixa desligar
  ativo: boolean;
}

export interface ISegundoFatorService {
  iniciar(conta: ContaDoLogin, ip: string | undefined): Promise<EtapaCodigo>;
  aparelhoLembrado(usuarioId: number, token: string | undefined): Promise<boolean>;
  // aparelho: token para o cookie, ou null se a pessoa não pediu para lembrar
  conferir(dados: unknown, ip: string | undefined): Promise<{ usuario: ContaDoLogin; aparelho: string | null }>;
  reenviar(dados: unknown, ip: string | undefined): Promise<{ enviado: boolean }>;
  opcao(usuarioId: number): Promise<OpcaoCodigo>;
  mudarOpcao(usuarioId: number, dados: unknown, ip: string | undefined): Promise<OpcaoCodigo>;
}
