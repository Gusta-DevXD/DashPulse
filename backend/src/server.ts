import express from "express";

const app = express();
app.use(express.json());

app.get("/saude", (_req, res) => {
    res.json({ ok: true })
});

app.listen(3333, () => console.log("API rodando em http://localhost:3333"));