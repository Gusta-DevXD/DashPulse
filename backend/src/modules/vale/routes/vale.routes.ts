import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { ValeController } from "../controllers/vale.controller.js";
import type { IValeService } from "../interfaces/vale.interfaces.js";
import { ValeRepository } from "../repositories/vale.repository.js";
import { ValeService } from "../services/vale.service.js";

// Monta o módulo dos vales de cada colaborador. Aceita um service substituto, como o cargoRoutes
export function valeRoutes(valeService?: IValeService): Router {
  const router = Router();

  const service = valeService ?? new ValeService(new ValeRepository());
  const controller = new ValeController(service);

  // GESTOR e FUNCIONARIO ficam de fora de tudo
  const podeAcessar = autorizar("ADMIN", "RH", "FINANCEIRO");

  router.get("/", autenticar, podeAcessar, controller.listar.bind(controller));
  router.post("/", autenticar, podeAcessar, controller.criar.bind(controller));
  router.put("/:id", autenticar, podeAcessar, controller.editar.bind(controller));
  router.delete("/:id", autenticar, podeAcessar, controller.excluir.bind(controller));

  return router;
}
