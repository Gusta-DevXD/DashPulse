import express from "express";
import { env } from "./config/env.js";
import { pool } from "./shared/database/pool.js";
import { errorHandler } from "./shared/middlewares/error-handler.js";
import { authRoutes } from "./modules/auth/routes/auth.routes.js";
import { cargoRoutes } from "./modules/cargo/routes/cargo.routes.js";
import { colaboradorRoutes } from "./modules/colaborador/routes/colaborador.routes.js";

const app = express();
app.disable("x-powered-by"); // não anuncia o framework
app.set("trust proxy", env.TRUST_PROXY);
app.use((_req, res, next) => {
    // As respostas têm dados pessoais e salários: não guardar em cache
    res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    next();
});
app.use(express.json());

// Só responde ok se o banco também estiver respondendo
app.get("/saude", async (_req, res) => {
    try {
        await pool.query("SELECT 1");
        res.json({ ok: true });
    } catch {
        res.status(503).json({ ok: false, error: "Banco indisponível." });
    }
});

app.use("/api/auth", authRoutes());
app.use("/api/cargos", cargoRoutes());
app.use("/api/colaboradores", colaboradorRoutes());

// Nenhuma rota acima atendeu: 404 no mesmo formato das outras respostas
app.use((_req, res) => {
    res.status(404).json({ ok: false, error: "Rota não encontrada." });
});

app.use(errorHandler);

// O Express 5 entrega o erro de porta ocupada ao próprio callback
app.listen(env.PORT, env.HOST, (erro) => {
    if (erro) {
        console.error("Não foi possível iniciar a API:", erro.message);
        process.exit(1);
    }
    console.log(`API rodando em http://localhost:${env.PORT}`);
});