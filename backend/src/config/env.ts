import { z } from "zod";

const EnvSchema = z.object({
  DATABASE_URL: z.url("deve ser uma URL de conexão"),
  JWT_SECRET: z.string().min(32, "deve ter pelo menos 32 caracteres"),
  PORT: z.coerce.number().int().positive().default(3333),
  // Por padrão a API só atende o próprio computador.
  // Em produção, use 0.0.0.0 para atender a rede
  HOST: z.string().default("127.0.0.1"),
  // Quantos proxies há na frente da API (0 = nenhum). Sem isso, atrás de um
  // proxy todos os usuários parecem ter o mesmo IP no limite de login
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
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
