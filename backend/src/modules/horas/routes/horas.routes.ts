import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { HorasController } from "../controllers/horas.controller.js";
import type { IHorasService } from "../interfaces/horas.interfaces.js";
import { HorasRepository } from "../repositories/horas.repository.js";
import { HorasService } from "../services/horas.service.js";

// Monta o módulo de horas. Aceita um service substituto, como o cargoRoutes
export function horasRoutes(horasService?: IHorasService): Router {
  const router = Router();

  const service = horasService ?? new HorasService(new HorasRepository());
  const controller = new HorasController(service);

  // A equipe: ADMIN, RH e GESTOR escolhem o colaborador. FINANCEIRO e FUNCIONARIO ficam de fora
  router.get("/espelho", autenticar, autorizar("ADMIN", "RH", "GESTOR"), controller.espelho.bind(controller));
  // O mês de todos de uma vez, para a planilha: os mesmos perfis do espelho
  router.get("/equipe", autenticar, autorizar("ADMIN", "RH", "GESTOR"), controller.equipe.bind(controller));
  // O próprio: qualquer usuário logado, só dos próprios dados (o service busca pelo usuário)
  router.get("/meu-espelho", autenticar, controller.meuEspelho.bind(controller));

  return router;
}
