import { Pool } from "pg";
import { env } from "../../config/env.js";
import { configurarSsl } from "./ssl.js";

const ssl = configurarSsl(env.DATABASE_CA);

// Um único pool para a API toda: todos os módulos dividem as mesmas conexões
export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  // Banco hospedado (ex: Supabase): criptografa e confere o certificado
  ...(ssl ? { ssl } : {}),
  max: env.DB_POOL_MAX,
  // Tempo máximo para conseguir uma conexão (abrir uma nova ou esperar uma livre)
  connectionTimeoutMillis: 5000,
  // O próprio banco cancela a consulta que passar de 5s
  statement_timeout: 5000,
  // Reserva para quando o banco está travado e nem cancelar consegue:
  // a API desiste de esperar. É um pouco maior pra o banco agir primeiro
  query_timeout: 6000,
});

// Uma conexão parada no pool pode cair (ex: o banco reiniciou) e emitir "error".
// Sem alguém ouvindo, o Node encerra o processo. O pool já descarta essa
// conexão e abre outra na próxima consulta, então aqui basta registrar
pool.on("error", (erro) => {
  console.error("Conexão com o banco perdida:", erro.message);
});
