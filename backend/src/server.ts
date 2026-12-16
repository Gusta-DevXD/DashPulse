import express from "express";
import { authRoutes } from "./modules/auth/routes/auth.routes.js";

const app = express();
app.use(express.json());

app.get("/saude", (_req, res) => {
    res.json({ ok: true })
});

app.use("/api/auth", authRoutes());

app.listen(3333, () => console.log("API rodando em http://localhost:3333"));