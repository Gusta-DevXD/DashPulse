import type { PoolClient } from "pg";
import { pool } from "./pool.js";

// Executa várias consultas como uma só: ou todas são salvas, ou nenhuma
export async function emTransacao<T>(operacao: (client: PoolClient) => Promise<T>): Promise<T> {
  // A transação precisa usar a mesma conexão do começo ao fim
  const client = await pool.connect();

  // Uma conexão emprestada não é vigiada pelo pool. Se ela cair no meio
  // e ninguém ouvir o "error", o Node encerra a API
  const aoCair = (erro: Error) => console.error("Conexão com o banco perdida:", erro.message);
  client.on("error", aoCair);

  let falhou = true;
  try {
    await client.query("BEGIN");
    const resultado = await operacao(client);
    await client.query("COMMIT");
    falhou = false;
    return resultado;
  } finally {
    client.off("error", aoCair);
    // Deu certo: devolve a conexão ao pool. Deu errado: fecha a conexão,
    // e o banco desfaz sozinho o que não teve COMMIT
    client.release(falhou);
  }
}
