import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { TipoValeController } from "../controllers/tipo-vale.controller.js";
import type { ITipoValeService } from "../interfaces/tipo-vale.interfaces.js";
import { TipoValeRepository } from "../repositories/tipo-vale.repository.js";
import { TipoValeService } from "../services/tipo-vale.service.js";

// Monta o módulo de tipos de vale. Aceita um service substituto, como o cargoRoutes
export function tipoValeRoutes(tipoValeService?: ITipoValeService): Router {
  const router = Router();

  const service = tipoValeService ?? new TipoValeService(new TipoValeRepository());
  const controller = new TipoValeController(service);

  // GESTOR e FUNCIONARIO ficam de fora de tudo
  const podeAcessar = autorizar("ADMIN", "RH", "FINANCEIRO");

  router.get("/", autenticar, podeAcessar, controller.listar.bind(controller));
  router.get("/:id", autenticar, podeAcessar, controller.buscarPorId.bind(controller));
  router.post("/", autenticar, podeAcessar, controller.criar.bind(controller));
  router.put("/:id", autenticar, podeAcessar, controller.editar.bind(controller));
  router.delete("/:id", autenticar, podeAcessar, controller.excluir.bind(controller));

  return router;
}
