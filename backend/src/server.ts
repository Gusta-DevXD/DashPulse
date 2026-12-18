import { criarApp } from "./app.js";
import { env } from "./config/env.js";

// O Express 5 entrega o erro de porta ocupada ao próprio callback
criarApp().listen(env.PORT, env.HOST, (erro) => {
  if (erro) {
    console.error("Não foi possível iniciar a API:", erro.message);
    process.exit(1);
  }
  console.log(`API rodando em http://localhost:${env.PORT}`);
});
