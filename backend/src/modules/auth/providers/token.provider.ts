import type { ITokenProvider } from "../interfaces/auth.interfaces";

/**
 * Provedor de token JWT (ISP).
 *
 * Implementação isolada para geração de token de acesso.
 * Em produção, substituir por jsonwebtoken.sign(). A assinatura está
 * isolada aqui para não impactar o serviço (OCP).
 */
export class TokenProvider implements ITokenProvider {
  private readonly secret: string;
  private readonly expiresIn: string;

  constructor(secret: string = "dashpulse_dev_secret", expiresIn: string = "24h") {
    this.secret = secret;
    this.expiresIn = expiresIn;
  }

  gerarToken(payload: { id: number; email: string; perfil: string }): string {
    // MVP: token simples (base64 do payload). Substituir por JWT em produção.
    return Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 86400000 })).toString("base64");
  }
}
