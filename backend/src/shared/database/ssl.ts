import type { ConnectionOptions } from "node:tls";

// Sem certificado, a conexão segue como sempre (o banco local do Docker não usa SSL).
// Com ele, a conexão é criptografada e o certificado do servidor é conferido
export function configurarSsl(ca: string | undefined): ConnectionOptions | undefined {
  if (!ca) return undefined;
  // Numa variável de ambiente de uma linha só, as quebras de linha vêm escritas como \n
  return { ca: ca.replace(/\\n/g, "\n"), rejectUnauthorized: true };
}

// Só o próprio computador. Um "?host=" no endereço mudaria o servidor
function bancoLocal(url: URL): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && !url.searchParams.has("host");
}

// Senha do banco, CPF e salário passam por esta conexão: fora do computador, só com
// criptografia. "semTls" é para rede privada, como a do Docker. null = pode conectar
export function problemaDoBanco(
  endereco: string, ca: string | undefined, semTls: boolean,
): { campo: "DATABASE_URL" | "DATABASE_CA"; mensagem: string } | null {
  const url = new URL(endereco);
  // O pg dá preferência ao endereço: um sslmode ali desligaria a conferência do certificado
  if (ca && [...url.searchParams.keys()].some((nome) => nome.startsWith("ssl"))) {
    return { campo: "DATABASE_URL", mensagem: "não pode ter sslmode nem outra opção de SSL junto com DATABASE_CA" };
  }
  if (!ca && !semTls && !bancoLocal(url)) {
    return { campo: "DATABASE_CA", mensagem: "é obrigatório para banco fora deste computador (em rede privada, use DATABASE_SEM_TLS=true)" };
  }
  return null;
}
