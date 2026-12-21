import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { FeriadoController } from "../controllers/feriado.controller.js";
import type { IFeriadoService } from "../interfaces/feriado.interfaces.js";
import { FeriadoRepository } from "../repositories/feriado.repository.js";
import { FeriadoService } from "../services/feriado.service.js";

// Monta o módulo de feriados. Aceita um service substituto, como o cargoRoutes
export function feriadoRoutes(feriadoService?: IFeriadoService): Router {
  const router = Router();

  const service = feriadoService ?? new FeriadoService(new FeriadoRepository());
  const controller = new FeriadoController(service);

  // O GESTOR consulta para acompanhar a equipe. FINANCEIRO e FUNCIONARIO ficam de fora
  const podeConsultar = autorizar("ADMIN", "RH", "GESTOR");
  const podeAlterar = autorizar("ADMIN", "RH");

  router.get("/", autenticar, podeConsultar, controller.listar.bind(controller));
  router.get("/:id", autenticar, podeConsultar, controller.buscarPorId.bind(controller));
  router.post("/", autenticar, podeAlterar, controller.criar.bind(controller));
  router.put("/:id", autenticar, podeAlterar, controller.editar.bind(controller));
  router.delete("/:id", autenticar, podeAlterar, controller.excluir.bind(controller));

  return router;
}
