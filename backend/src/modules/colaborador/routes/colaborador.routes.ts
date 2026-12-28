import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { ColaboradorController } from "../controllers/colaborador.controller.js";
import type { IColaboradorService } from "../interfaces/colaborador.interfaces.js";
import { ColaboradorRepository } from "../repositories/colaborador.repository.js";
import { ColaboradorService } from "../services/colaborador.service.js";

// Monta o módulo de colaboradores. Aceita um service substituto, como o cargoRoutes
export function colaboradorRoutes(colaboradorService?: IColaboradorService): Router {
  const router = Router();

  const service = colaboradorService ?? new ColaboradorService(new ColaboradorRepository());
  const controller = new ColaboradorController(service);

  // FUNCIONARIO fica de fora por enquanto (RF42 é da Fase 2).
  // O GESTOR consulta, mas o service tira o salário da resposta
  const podeConsultar = autorizar("ADMIN", "RH", "FINANCEIRO", "GESTOR");
  const podeAlterar = autorizar("ADMIN", "RH");
  const podeMudarSalario = autorizar("ADMIN", "RH", "FINANCEIRO");

  // Não há DELETE: colaborador é só ativado ou desativado (RF13)
  router.get("/", autenticar, podeConsultar, controller.listar.bind(controller));
  router.get("/:id", autenticar, podeConsultar, controller.buscarPorId.bind(controller));
  router.post("/", autenticar, podeAlterar, controller.criar.bind(controller));
  router.post("/importar", autenticar, podeAlterar, controller.importar.bind(controller));
  router.put("/:id", autenticar, podeAlterar, controller.editar.bind(controller));
  router.patch("/:id/status", autenticar, podeAlterar, controller.alterarStatus.bind(controller));
  router.patch("/:id/salario", autenticar, podeMudarSalario, controller.alterarSalario.bind(controller));

  return router;
}
