import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { PendenciaController } from "../controllers/pendencia.controller.js";
import type { IPendenciaService } from "../interfaces/pendencia.interfaces.js";
import { PendenciaRepository } from "../repositories/pendencia.repository.js";
import { PendenciaService } from "../services/pendencia.service.js";

// Monta o módulo de pendências. Aceita um service substituto, como o cargoRoutes
export function pendenciaRoutes(pendenciaService?: IPendenciaService): Router {
  const router = Router();

  const service = pendenciaService ?? new PendenciaService(new PendenciaRepository());
  const controller = new PendenciaController(service);

  // Quem consulta colaboradores vê; os exames só saem para ADMIN e RH (no service).
  // O FUNCIONARIO fica de fora
  router.get("/", autenticar, autorizar("ADMIN", "RH", "GESTOR", "FINANCEIRO"), controller.listar.bind(controller));

  return router;
}
