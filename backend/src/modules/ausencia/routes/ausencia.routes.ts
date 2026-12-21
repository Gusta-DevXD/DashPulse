import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { AusenciaController } from "../controllers/ausencia.controller.js";
import type { IAusenciaService } from "../interfaces/ausencia.interfaces.js";
import { AusenciaRepository } from "../repositories/ausencia.repository.js";
import { AusenciaService } from "../services/ausencia.service.js";

// Monta o módulo de férias e afastamentos. Aceita um service substituto, como o cargoRoutes
export function ausenciaRoutes(ausenciaService?: IAusenciaService): Router {
  const router = Router();

  const service = ausenciaService ?? new AusenciaService(new AusenciaRepository());
  const controller = new AusenciaController(service);

  // O GESTOR consulta para planejar a equipe (sem o motivo). FINANCEIRO e FUNCIONARIO ficam de fora
  const podeConsultar = autorizar("ADMIN", "RH", "GESTOR");
  const podeAlterar = autorizar("ADMIN", "RH");

  router.get("/", autenticar, podeConsultar, controller.listar.bind(controller));
  router.get("/:id", autenticar, podeConsultar, controller.buscarPorId.bind(controller));
  router.post("/", autenticar, podeAlterar, controller.criar.bind(controller));
  router.put("/:id", autenticar, podeAlterar, controller.editar.bind(controller));
  router.delete("/:id", autenticar, podeAlterar, controller.excluir.bind(controller));

  return router;
}
