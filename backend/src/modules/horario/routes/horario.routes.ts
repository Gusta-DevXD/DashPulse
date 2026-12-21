import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { HorarioController } from "../controllers/horario.controller.js";
import type { IHorarioService } from "../interfaces/horario.interfaces.js";
import { HorarioRepository } from "../repositories/horario.repository.js";
import { HorarioService } from "../services/horario.service.js";

// Monta o módulo de horários. Aceita um service substituto, como o cargoRoutes
export function horarioRoutes(horarioService?: IHorarioService): Router {
  const router = Router();

  const service = horarioService ?? new HorarioService(new HorarioRepository());
  const controller = new HorarioController(service);

  // O GESTOR consulta para acompanhar a equipe. FINANCEIRO e FUNCIONARIO ficam de fora
  const podeConsultar = autorizar("ADMIN", "RH", "GESTOR");
  const podeAlterar = autorizar("ADMIN", "RH");

  router.get("/", autenticar, podeConsultar, controller.listar.bind(controller));
  router.get("/:id", autenticar, podeConsultar, controller.buscarPorId.bind(controller));
  router.post("/", autenticar, podeAlterar, controller.criar.bind(controller));
  // Liga o colaborador a um horário. Rota à parte para não mexer no cadastro de colaboradores
  router.put("/colaborador/:colaboradorId", autenticar, podeAlterar, controller.vincular.bind(controller));
  router.put("/:id", autenticar, podeAlterar, controller.editar.bind(controller));
  router.delete("/:id", autenticar, podeAlterar, controller.excluir.bind(controller));

  return router;
}
