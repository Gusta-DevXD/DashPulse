import { existsSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { problemaDoBanco } from "../shared/database/ssl.js";

export const producao = process.env.NODE_ENV === "production";
// "VARIAVEL=" no .env conta como não informada
const opcional = z.string().optional().transform((valor) => valor || undefined);

const EnvSchema = z.object({
  DATABASE_URL: z.url("deve ser uma URL de conexão"),
  // Certificado (PEM) da autoridade do banco. Com ele, a conexão usa SSL conferido.
  // A DATABASE_URL não deve ter sslmode: o certificado é quem define o SSL
  DATABASE_CA: opcional,
  // Aceita banco de fora sem criptografia. Só para rede privada, como a do Docker
  DATABASE_SEM_TLS: opcional.pipe(z.literal("true", "só aceita true").optional()),
  // Conexões por instância da API. Em hospedagem serverless, use poucas
  DB_POOL_MAX: z.coerce.number().int().positive().default(10),
  JWT_SECRET: z.string().min(32, "deve ter pelo menos 32 caracteres"),
  PORT: z.coerce.number().int().positive().default(3333),
  // Por padrão a API só atende o próprio computador.
  // Em produção, use 0.0.0.0 para atender a rede
  HOST: z.string().default("127.0.0.1"),
  // Quantos proxies há na frente da API (0 = nenhum). Sem isso, atrás de um
  // proxy todos os usuários parecem ter o mesmo IP no limite de login
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  // Endereço do front-end, usado nos links enviados por e-mail
  APP_URL: z.url("deve ser o endereço do site").default("http://localhost:5173"),
  // Sem SMTP_HOST, fora de produção, os e-mails saem no terminal
  SMTP_HOST: opcional,
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: opcional,
  SMTP_PASS: opcional,
  EMAIL_REMETENTE: opcional,
  // Pasta do build do front-end. Com ela, a API também entrega as telas
  PASTA_TELAS: opcional,
}).superRefine((e, ctx) => {
  const exigir = (ok: unknown, campo: string, message: string) => {
    if (!ok) ctx.addIssue({ code: "custom", path: [campo], message });
  };
  const problema = problemaDoBanco(e.DATABASE_URL, e.DATABASE_CA, e.DATABASE_SEM_TLS === "true");
  if (problema) exigir(false, problema.campo, problema.mensagem);
  if (e.PASTA_TELAS) exigir(existsSync(join(e.PASTA_TELAS, "index.html")), "PASTA_TELAS", "não tem um index.html");
  if (e.SMTP_HOST) exigir(e.EMAIL_REMETENTE, "EMAIL_REMETENTE", "é obrigatório quando há SMTP_HOST");
  if (producao) {
    exigir(e.SMTP_HOST, "SMTP_HOST", "é obrigatório em produção");
    exigir(e.APP_URL.startsWith("https://"), "APP_URL", "deve usar https em produção");
  }
});

const resultado = EnvSchema.safeParse(process.env);

if (!resultado.success) {
  console.error("❌ Variáveis de ambiente inválidas:");
  for (const erro of resultado.error.issues) {
    console.error(`  - ${erro.path.join(".")}: ${erro.message}`);
  }
  process.exit(1);
}

export const env = resultado.data;
