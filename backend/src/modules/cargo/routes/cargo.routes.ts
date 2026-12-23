import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { CargoController } from "../controllers/cargo.controller.js";
import type { ICargoService } from "../interfaces/cargo.interfaces.js";
import { CargoRepository } from "../repositories/cargo.repository.js";
import { CargoService } from "../services/cargo.service.js";

// Monta o módulo de cargos. Aceita um service substituto, como o authRoutes
export function cargoRoutes(cargoService?: ICargoService): Router {
  const router = Router();

  const service = cargoService ?? new CargoService(new CargoRepository());
  const controller = new CargoController(service);

  // FUNCIONARIO fica de fora de tudo, porque o cargo tem salário de referência
  const podeConsultar = autorizar("ADMIN", "RH", "FINANCEIRO", "GESTOR");
  const podeAlterar = autorizar("ADMIN", "RH");

  // Toda rota daqui passa primeiro pelo autenticar, depois pelo perfil
  router.get("/", autenticar, podeConsultar, controller.listar.bind(controller));
  router.get("/:id", autenticar, podeConsultar, controller.buscarPorId.bind(controller));
  // Mostra o e-mail de quem editou: só quem altera cargos
  router.get("/:id/historico", autenticar, podeAlterar, controller.historico.bind(controller));
  router.post("/", autenticar, podeAlterar, controller.criar.bind(controller));
  router.put("/:id", autenticar, podeAlterar, controller.editar.bind(controller));
  router.delete("/:id", autenticar, podeAlterar, controller.excluir.bind(controller));

  return router;
}
