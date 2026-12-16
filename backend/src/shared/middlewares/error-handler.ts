import type { ErrorRequestHandler } from "express";
import { AppError } from "../errors/app-error.js";

/**
 * Tratamento global de erros. Deve ser registrado depois de todas as rotas.
 */
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof AppError) {
    return res.status(error.status).json({ ok: false, error: error.message });
  }

  if (error?.type === "entity.parse.failed") {
    return res.status(400).json({ ok: false, error: "JSON inválido." });
  }

  if (error?.type === "entity.too.large") {
    return res.status(413).json({ ok: false, error: "Requisição muito grande." });
  }

  // Erro inesperado: detalhe no terminal, mensagem genérica para o cliente.
  console.error(`[${req.method} ${req.originalUrl}]`, error);
  return res.status(500).json({ ok: false, error: "Erro interno do servidor" });
};
