import express, { type RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";

// 3 MB: abaixo do corte da Vercel (4,5 MB por requisição)
const TAMANHO_MAXIMO = 3 * 1024 * 1024;

// Lê o corpo como bytes, sem interpretar. O app.ts só lê JSON, então só as rotas com este
// middleware recebem arquivo. Use sempre depois do autenticar
const lerBytes = express.raw({ type: () => true, limit: TAMANHO_MAXIMO });

export const receberArquivo: RequestHandler = (req, res, next) => {
  lerBytes(req, res, (erro?: unknown) => {
    // Troca o erro genérico do Express por um que a pessoa entenda
    if ((erro as { type?: string } | undefined)?.type === "entity.too.large") {
      return next(new AppError(413, "ARQUIVO_GRANDE", "O arquivo deve ter no máximo 3 MB."));
    }
    next(erro);
  });
};
