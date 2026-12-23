import express, { type RequestHandler } from "express";
import { AppError } from "../../../shared/errors/app-error.js";
import { TAMANHO_MAXIMO } from "../dto/anexo.dto.js";

// Lê o corpo como bytes, sem interpretar. O app.ts só lê JSON, então esta é a única rota que recebe arquivo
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
