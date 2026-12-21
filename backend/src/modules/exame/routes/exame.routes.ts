import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { ExameController } from "../controllers/exame.controller.js";
import type { IExameService } from "../interfaces/exame.interfaces.js";
import { ExameRepository } from "../repositories/exame.repository.js";
import { ExameService } from "../services/exame.service.js";

// Monta o módulo de exames. Aceita um service substituto, como o cargoRoutes
export function exameRoutes(exameService?: IExameService): Router {
  const router = Router();

  const service = exameService ?? new ExameService(new ExameRepository());
  const controller = new ExameController(service);

  // Dado de saúde (LGPD): só ADMIN e RH, inclusive na consulta
  const podeAcessar = autorizar("ADMIN", "RH");

  router.get("/", autenticar, podeAcessar, controller.listar.bind(controller));
  router.get("/:id", autenticar, podeAcessar, controller.buscarPorId.bind(controller));
  router.post("/", autenticar, podeAcessar, controller.criar.bind(controller));
  router.put("/:id", autenticar, podeAcessar, controller.editar.bind(controller));
  router.delete("/:id", autenticar, podeAcessar, controller.excluir.bind(controller));

  return router;
}
