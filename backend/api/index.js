// Ponto de entrada na Vercel: exporta o app em vez de abrir a porta (o server.ts não é usado).
// Importa o que o tsc gerou em dist/ (npm run build:dist roda antes, no buildCommand)
import { waitUntil } from "@vercel/functions";
import { criarApp } from "../dist/app.js";
import { definirEsperaExterna } from "../dist/shared/tarefas/segundo-plano.js";

// O e-mail de "esqueci a senha" sai depois da resposta: a Vercel espera por ele
definirEsperaExterna(waitUntil);

export default criarApp();
