// Ponto de entrada na Vercel: exporta o app em vez de abrir a porta (o server.ts não é usado).
// Importa o que o tsc gerou em dist/ (npm run build:dist roda antes, no buildCommand)
import { attachDatabasePool, waitUntil } from "@vercel/functions";
import { criarApp } from "../dist/app.js";
import { pool } from "../dist/shared/database/pool.js";
import { definirEsperaExterna } from "../dist/shared/tarefas/segundo-plano.js";

// O e-mail de "esqueci a senha" sai depois da resposta: a Vercel espera por ele
definirEsperaExterna(waitUntil);

// Congelada, a função não fecha as conexões paradas, e elas ocupam vaga no banco. Assim a Vercel
// só congela depois que o pool as fecha (10 s sem uso)
attachDatabasePool(pool);

export default criarApp();
