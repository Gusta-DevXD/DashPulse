import { criarApp } from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./shared/database/pool.js";

// O Express 5 entrega o erro de porta ocupada ao próprio callback
const servidor = criarApp().listen(env.PORT, env.HOST, (erro) => {
  if (erro) {
    console.error("Não foi possível iniciar a API:", erro.message);
    process.exit(1);
  }
  console.log(`API rodando em http://localhost:${env.PORT}`);
});

// A hospedagem (ou o docker stop) avisa antes de encerrar: termina os pedidos em
// andamento e fecha o banco, em vez de cortar no meio
function desligar(sinal: string) {
  console.log(`${sinal} recebido: encerrando a API...`);
  // Se algo travar, sai assim mesmo. O unref não deixa o próprio timer segurar o processo
  setTimeout(() => process.exit(1), 10_000).unref();
  servidor.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.once("SIGTERM", desligar);
process.once("SIGINT", desligar);
