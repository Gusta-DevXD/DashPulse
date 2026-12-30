import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { AlteracaoController } from "../controllers/alteracao.controller.js";
import type { IAlteracaoService } from "../interfaces/alteracao.interfaces.js";
import { AlteracaoRepository } from "../repositories/alteracao.repository.js";
import { AlteracaoService } from "../services/alteracao.service.js";

// Monta o módulo das últimas alterações (RF11), só de leitura. Aceita um service substituto, como o cargoRoutes
export function alteracaoRoutes(alteracaoService?: IAlteracaoService): Router {
  const router = Router();

  const service = alteracaoService ?? new AlteracaoService(new AlteracaoRepository());
  const controller = new AlteracaoController(service);

  // A lista tem exames, faltas e atestados: só quem abre essas telas vê
  router.get("/", autenticar, autorizar("ADMIN", "RH"), controller.listar.bind(controller));

  return router;
}
