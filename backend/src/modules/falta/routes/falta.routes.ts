import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { FaltaController } from "../controllers/falta.controller.js";
import type { IFaltaService } from "../interfaces/falta.interfaces.js";
import { FaltaRepository } from "../repositories/falta.repository.js";
import { FaltaService } from "../services/falta.service.js";

// Monta o módulo de faltas. Aceita um service substituto, como o cargoRoutes
export function faltaRoutes(faltaService?: IFaltaService): Router {
  const router = Router();

  const service = faltaService ?? new FaltaService(new FaltaRepository());
  const controller = new FaltaController(service);

  // O GESTOR consulta para acompanhar a equipe (sem o motivo). FINANCEIRO e FUNCIONARIO ficam de fora
  const podeConsultar = autorizar("ADMIN", "RH", "GESTOR");
  const podeAlterar = autorizar("ADMIN", "RH");

  router.get("/", autenticar, podeConsultar, controller.listar.bind(controller));
  router.get("/:id", autenticar, podeConsultar, controller.buscarPorId.bind(controller));
  router.post("/", autenticar, podeAlterar, controller.criar.bind(controller));
  router.put("/:id", autenticar, podeAlterar, controller.editar.bind(controller));
  router.delete("/:id", autenticar, podeAlterar, controller.excluir.bind(controller));

  return router;
}
