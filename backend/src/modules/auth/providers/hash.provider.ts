import bcrypt from "bcrypt";
import type { IHashProvider } from "../interfaces/auth.interfaces.js";

const { compare, hash } = bcrypt;

/**
 * Provedor de hash de senha (ISP).
 *
 * Implementação real com bcrypt para comparação e geração de hashes.
 * Isolada da camada de serviço para respeitar o OCP: pode ser trocada
 * (ex: por argon2 ou scrypt) sem alterar o AuthService.
 */
export class HashProvider implements IHashProvider {
  //Compara uma senha em texto plano com um hash armazenado.
  
  async comparar(senha: string, hash: string): Promise<boolean> {
    return compare(senha, hash);
  }

   /* Gera um hash bcrypt a partir de uma senha em texto plano.
   * Útil para cadastro de usuários (futuro passo).
   */
  async gerarHash(senha: string): Promise<string> {
    const saltRounds = 10;
    return hash(senha, saltRounds);
  }
}
