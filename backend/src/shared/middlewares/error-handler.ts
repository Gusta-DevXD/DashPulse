import type { ErrorRequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import { descreverErro } from "../errors/descrever-erro.js";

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

  // Outros erros de entrada detectados pelo Express (URL malformada, charset ou
  // compressão não aceitos) já trazem um status 4xx, ou vêm da descompressão (Z_)
  const status = error?.status ?? (String(error?.code).startsWith("Z_") ? 400 : undefined);
  if (status >= 400 && status < 500) {
    return res.status(status).json({ ok: false, error: "Requisição inválida." });
  }

  // Erro inesperado: descrição no terminal, mensagem genérica para o cliente.
  // O que vem depois do "?" fica de fora: pode ser o nome de alguém numa busca
  console.error(`[${req.method} ${req.originalUrl.split("?")[0]}]`, descreverErro(error));
  return res.status(500).json({ ok: false, error: "Erro interno do servidor" });
};
