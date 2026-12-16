import JWT from "jsonwebtoken";
import { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import type { ITokenProvider, TokenPayload } from "../interfaces/auth.interfaces.js";

// Formato mínimo do token. Sem "exp" ele nunca expiraria, então é obrigatório
const PayloadSchema = z.object({
  id: z.number().int().positive(),
  exp: z.number(),
});

/**
 * Provedor de token JWT (ISP).
 * Implementação real com jsonwebtoken para geração de token de acesso assinado.
 * Isolada da camada de serviço para respeitar o OCP: pode ser trocada
 * (ex: por outra biblioteca ou estratégia de token) sem alterar o AuthService.
 */
export class TokenProvider implements ITokenProvider {
  private readonly secret: string;
  private readonly expiresIn: string;

  constructor(secret: string | undefined = process.env.JWT_SECRET, expiresIn: string = "24h") {
    if (!secret) {
      throw new Error("JWT_SECRET não definido. Configure a variável no .env");
    }
    this.secret = secret;
    this.expiresIn = expiresIn;
  }

  gerarToken(payload: { id: number; email: string; perfil: string }): string {
    return JWT.sign(payload, this.secret, { expiresIn: this.expiresIn as any });
  }

  // Confere o token e devolve o id do usuário. Qualquer problema vira 401
  verificarToken(token: string): TokenPayload {
    try {
      // Checa a assinatura e a expiração. O algoritmo é fixo, o token não pode escolher outro
      const decodificado = JWT.verify(token, this.secret, { algorithms: ["HS256"] });

      // Assinatura válida não garante o formato: confere se tem id e exp
      const { id } = PayloadSchema.parse(decodificado);
      return { id };
    } catch {
      // Mesma mensagem para expirado, adulterado ou malformado, pra não dar pista
      throw new AppError(401, "TOKEN_INVALIDO", "Token inválido ou expirado.");
    }
  }
}
