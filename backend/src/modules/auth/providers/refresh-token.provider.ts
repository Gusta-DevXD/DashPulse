import { createHash, randomBytes } from "node:crypto";
import type { IRefreshTokenProvider } from "../interfaces/auth.interfaces.js";

// O refresh token é só um número aleatório grande: não carrega dado nenhum
export class RefreshTokenProvider implements IRefreshTokenProvider {
  gerar(): string {
    return randomBytes(32).toString("base64url");
  }

  // SHA-256 basta (sem bcrypt): o token é longo e aleatório, não dá para adivinhar
  gerarHash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }
}
