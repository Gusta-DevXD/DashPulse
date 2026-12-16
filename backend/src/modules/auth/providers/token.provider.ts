import JWT from "jsonwebtoken";
import type { ITokenProvider } from "../interfaces/auth.interfaces.js";

/**
 * Provedor de token JWT (ISP).
 * Implementação real com jsonwebtoken para geração de token de acesso assinado.
 * Isolada da camada de serviço para respeitar o OCP: pode ser trocada
 * (ex: por outra biblioteca ou estratégia de token) sem alterar o AuthService.
 */
export class TokenProvider implements ITokenProvider {
  private readonly secret: string;
  private readonly expiresIn: string;

  constructor(secret: string = process.env.JWT_SECRET ?? "dashpulse_dev_secret", expiresIn: string = "24h") {
    this.secret = secret;
    this.expiresIn = expiresIn;
  }

  gerarToken(payload: { id: number; email: string; perfil: string }): string {
    return JWT.sign(payload, this.secret, { expiresIn: this.expiresIn as any });
  }
}
