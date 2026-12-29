// npm run admin:codigo -- pessoa@empresa.com
import { env } from "../config/env.js";
import { codigoDoAdmin } from "../modules/auth/services/codigo-terminal.js";
import { pool } from "../shared/database/pool.js";

try {
  const codigo = await codigoDoAdmin(process.argv[2] ?? "", env.JWT_SECRET);
  console.log(`Código para entrar (vale 10 minutos e só uma vez): ${codigo}`);
} catch (erro) {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exitCode = 1;
} finally {
  await pool.end();
}
