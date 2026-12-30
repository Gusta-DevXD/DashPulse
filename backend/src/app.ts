import express, { type Express } from "express";
import { rateLimit } from "express-rate-limit";
import { env, producao } from "./config/env.js";
import { pool } from "./shared/database/pool.js";
import { criarEnviadorEmail, type EnviadorEmail } from "./shared/email/enviador.js";
import { errorHandler } from "./shared/middlewares/error-handler.js";
import { telas } from "./shared/telas/telas.js";
import { alteracaoRoutes } from "./modules/alteracao/routes/alteracao.routes.js";
import { anexoRoutes } from "./modules/anexo/routes/anexo.routes.js";
import { authRoutes } from "./modules/auth/routes/auth.routes.js";
import { ausenciaRoutes } from "./modules/ausencia/routes/ausencia.routes.js";
import { bancoRoutes } from "./modules/banco/routes/banco.routes.js";
import { cargoRoutes } from "./modules/cargo/routes/cargo.routes.js";
import { colaboradorRoutes } from "./modules/colaborador/routes/colaborador.routes.js";
import { calendarioRoutes } from "./modules/calendario/routes/calendario.routes.js";
import { eventoRoutes } from "./modules/evento/routes/evento.routes.js";
import { horasRoutes } from "./modules/horas/routes/horas.routes.js";
import { marcacaoRoutes } from "./modules/marcacao/routes/marcacao.routes.js";
import { meuRoutes } from "./modules/meu/routes/meu.routes.js";
import { horarioRoutes } from "./modules/horario/routes/horario.routes.js";
import { feriadoRoutes } from "./modules/feriado/routes/feriado.routes.js";
import { fechamentoValeRoutes } from "./modules/fechamento-vale/routes/fechamento-vale.routes.js";
import { faltaRoutes } from "./modules/falta/routes/falta.routes.js";
import { exameRoutes } from "./modules/exame/routes/exame.routes.js";
import { pendenciaRoutes } from "./modules/pendencia/routes/pendencia.routes.js";
import { solicitacaoRoutes } from "./modules/solicitacao/routes/solicitacao.routes.js";
import { tipoValeRoutes } from "./modules/tipo-vale/routes/tipo-vale.routes.js";
import { usuarioRoutes } from "./modules/usuario/routes/usuario.routes.js";
import { valeRoutes } from "./modules/vale/routes/vale.routes.js";

// Monta a API sem abrir a porta: o server.ts dá o listen, e os testes também usam
export function criarApp({
  email = criarEnviadorEmail(),
  pastaTelas = env.PASTA_TELAS,
  limitePorMinuto = 600,
}: { email?: EnviadorEmail; pastaTelas?: string | undefined; limitePorMinuto?: number } = {}): Express {
  const app = express();
  app.disable("x-powered-by"); // não anuncia o framework
  app.set("trust proxy", env.TRUST_PROXY);
  app.use((_req, res, next) => {
    // As respostas têm dados pessoais e salários: não guardar em cache
    res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    // O navegador passa a usar só https neste endereço, por um ano
    if (producao) res.set("Strict-Transport-Security", "max-age=31536000");
    next();
  });

  // Freia robô e programa em laço. É por IP, e o escritório inteiro pode dividir um só: por
  // isso é folgado. Vem antes do express.json para nem ler o corpo de quem passou do limite
  app.use("/api", rateLimit({
    windowMs: 60 * 1000,
    limit: limitePorMinuto,
    message: { ok: false, error: "Muitos pedidos seguidos. Aguarde um minuto e tente de novo." },
  }));
  app.use(express.json());

  // Só responde ok se o banco também estiver respondendo. A rota é pública: a resposta do
  // banco vale por 5 segundos, para muitos pedidos não virarem muitas consultas
  let consultadoEm = 0;
  let consulta: Promise<unknown> | undefined;
  app.get("/saude", async (_req, res) => {
    if (!consulta || Date.now() - consultadoEm > 5000) {
      consultadoEm = Date.now();
      consulta = pool.query("SELECT 1");
    }
    try {
      await consulta;
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false, error: "Banco indisponível." });
    }
  });

  app.use("/api/auth", authRoutes(email));
  app.use("/api/cargos", cargoRoutes());
  app.use("/api/colaboradores", colaboradorRoutes());
  app.use("/api/exames", exameRoutes());
  app.use("/api/ausencias", ausenciaRoutes());
  app.use("/api/faltas", faltaRoutes());
  app.use("/api/anexos", anexoRoutes());
  app.use("/api/feriados", feriadoRoutes());
  app.use("/api/horarios", horarioRoutes());
  app.use("/api/marcacoes", marcacaoRoutes());
  app.use("/api/horas", horasRoutes());
  app.use("/api/banco-horas", bancoRoutes());
  app.use("/api/pendencias", pendenciaRoutes());
  app.use("/api/eventos", eventoRoutes());
  app.use("/api/calendario", calendarioRoutes());
  app.use("/api/alteracoes", alteracaoRoutes());
  app.use("/api/tipos-vale", tipoValeRoutes());
  app.use("/api/vales", valeRoutes());
  app.use("/api/fechamentos-vale", fechamentoValeRoutes());
  app.use("/api/meu", meuRoutes());
  app.use("/api/solicitacoes", solicitacaoRoutes());
  app.use("/api/usuarios", usuarioRoutes(email));

  // Em produção a API também entrega as telas; no desenvolvimento, quem entrega é o Vite
  if (pastaTelas) app.use(telas(pastaTelas));

  // Nenhuma rota acima atendeu: 404 no mesmo formato das outras respostas
  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: "Rota não encontrada." });
  });

  app.use(errorHandler);
  return app;
}
