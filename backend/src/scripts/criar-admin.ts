// npm run admin:criar -- pessoa@empresa.com
import { env } from "../config/env.js";
import { LinkSenha } from "../modules/auth/providers/link-senha.provider.js";
import { RefreshTokenProvider } from "../modules/auth/providers/refresh-token.provider.js";
import { SenhaRepository } from "../modules/auth/repositories/senha.repository.js";
import { prepararAdmin } from "../modules/usuario/services/primeiro-admin.js";
import { pool } from "../shared/database/pool.js";

const links = new LinkSenha(new SenhaRepository(), new RefreshTokenProvider(), env.APP_URL);

try {
  const { link, horas } = await prepararAdmin(process.argv[2] ?? "", links);
  // Impresso em vez de enviado: funciona mesmo sem SMTP
  console.log(`Abra este link para criar a senha (vale ${horas} h e só uma vez):\n\n${link}\n`);
} catch (erro) {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exitCode = 1;
} finally {
  await pool.end();
}
