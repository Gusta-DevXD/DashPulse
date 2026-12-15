import type { IHashProvider } from "../interfaces/auth.interfaces";

/**
 * Provedor de hash de senha (ISP).
 * Implementação isolada para comparação de senhas.
 * Pode ser substituída por bcrypt.compare sem afetar o serviço (OCP).
 */
export class HashProvider implements IHashProvider {
  async comparar(senha: string, hash: string): Promise<boolean> {
    // MVP: comparação direta. Em produção, substituir por bcrypt.compare(senha, hash).
    return senha === hash;
  }
}
