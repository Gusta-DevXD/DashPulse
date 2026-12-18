import { criarApp } from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./shared/database/pool.js";
import { aguardarTarefas } from "./shared/tarefas/segundo-plano.js";

// O Express 5 entrega o erro de porta ocupada ao próprio callback
const servidor = criarApp().listen(env.PORT, env.HOST, (erro) => {
  if (erro) {
    console.error("Não foi possível iniciar a API:", erro.message);
    process.exit(1);
  }
  console.log(`API rodando em http://localhost:${env.PORT}`);
});

// A hospedagem (ou o docker stop) avisa antes de encerrar: termina os pedidos em
// andamento e os e-mails a caminho, e fecha o banco, em vez de cortar no meio
let encerrando = false;

function desligar(sinal: string) {
  if (encerrando) return; // um segundo sinal não interrompe o que já começou
  encerrando = true;
  console.log(`${sinal} recebido: encerrando a API...`);
  // Se algo travar, sai assim mesmo. O unref não deixa o próprio timer segurar o processo
  setTimeout(() => process.exit(1), 10_000).unref();
  servidor.close(async () => {
    await aguardarTarefas();
    await pool.end();
    process.exit(0);
  });
}

// Com "once", um sinal repetido ficaria sem ouvinte e mataria o processo na hora
process.on("SIGTERM", desligar);
process.on("SIGINT", desligar);
