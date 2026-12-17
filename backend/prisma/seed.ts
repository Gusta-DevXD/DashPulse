import { Pool } from "pg";
import bcrypt from "bcrypt";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Só aceita banco no próprio computador. URL inválida conta como não local
function bancoLocal(url: string | undefined): boolean {
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url ?? "").hostname);
  } catch {
    return false;
  }
}

async function main() {
  // Este seed redefine a senha do admin para 123456
  if (process.env.NODE_ENV === "production" || !bancoLocal(process.env.DATABASE_URL)) {
    throw new Error("O seed cria um admin com senha 123456 e só pode rodar em banco local.");
  }

  const email = "admin@empresa.com";
  const senha = "123456";
  const senhaHash = await bcrypt.hash(senha, 10);

  // Verifica se o usuário já existe
  const existing = await pool.query(`SELECT id FROM "Usuario" WHERE email = $1`, [email]);

  let usuario;
  if (existing.rows.length > 0) {
    // Atualiza
    const result = await pool.query(
      `UPDATE "Usuario" SET "senhaHash" = $1, perfil = $2, ativo = $3, "versaoSessao" = "versaoSessao" + 1 WHERE email = $4 RETURNING id, email, perfil, ativo`,
      [senhaHash, "ADMIN", true, email]
    );
    usuario = result.rows[0];
  } else {
    // Cria
    const result = await pool.query(
      `INSERT INTO "Usuario" (email, "senhaHash", perfil, ativo, "criadoEm") VALUES ($1, $2, $3, $4, NOW()) RETURNING id, email, perfil, ativo`,
      [email, senhaHash, "ADMIN", true]
    );
    usuario = result.rows[0];
  }

  console.log("✅ Usuário de teste criado/atualizado:");
  console.log(`   E-mail: ${usuario.email}`);
  console.log(`   Perfil: ${usuario.perfil}`);
  console.log(`   Senha (texto plano): ${senha}`);
}

main()
  .catch((e) => {
    console.error("❌ Erro ao executar seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
