import express from "express";
import { env } from "./config/env.js";
import { errorHandler } from "./shared/middlewares/error-handler.js";
import { authRoutes } from "./modules/auth/routes/auth.routes.js";
import { cargoRoutes } from "./modules/cargo/routes/cargo.routes.js";
import { colaboradorRoutes } from "./modules/colaborador/routes/colaborador.routes.js";

const app = express();
app.use(express.json());

app.get("/saude", (_req, res) => {
    res.json({ ok: true })
});

app.use("/api/auth", authRoutes());
app.use("/api/cargos", cargoRoutes());
app.use("/api/colaboradores", colaboradorRoutes());

// Nenhuma rota acima atendeu: 404 no mesmo formato das outras respostas
app.use((_req, res) => {
    res.status(404).json({ ok: false, error: "Rota não encontrada." });
});

app.use(errorHandler);

app.listen(env.PORT, env.HOST, () => console.log(`API rodando em http://localhost:${env.PORT}`));