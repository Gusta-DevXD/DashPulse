import type { ConnectionOptions } from "node:tls";

// Sem certificado, a conexão segue como sempre (o banco local do Docker não usa SSL).
// Com ele, a conexão é criptografada e o certificado do servidor é conferido
export function configurarSsl(ca: string | undefined): ConnectionOptions | undefined {
  if (!ca) return undefined;
  // Numa variável de ambiente de uma linha só, as quebras de linha vêm escritas como \n
  return { ca: ca.replace(/\\n/g, "\n"), rejectUnauthorized: true };
}
