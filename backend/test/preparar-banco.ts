import { execSync } from "node:child_process";
import { Client } from "pg";
import { urlDeTeste } from "./trava.js";

// Roda antes dos testes de rota: cria o banco de teste e aplica as migrações
const url = urlDeTeste(process.env.DATABASE_URL);
const banco = url.pathname.slice(1);

// Não dá para criar um banco estando dentro dele: conecta no "postgres", que sempre existe
const administrativo = new URL(url);
administrativo.pathname = "/postgres";

const client = new Client({ connectionString: administrativo.href });
await client.connect();
const existe = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [banco]);
if (existe.rowCount === 0) await client.query(`CREATE DATABASE "${banco}"`);
await client.end();

// --no-advance-ref: não mexe no migrations/app/refs/db.json, do banco de desenvolvimento
execSync(`npx prisma db migrate --db "${url.href}" --no-advance-ref`, { stdio: "inherit" });
