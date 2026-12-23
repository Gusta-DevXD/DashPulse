import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { FechamentoValeController } from "../controllers/fechamento-vale.controller.js";
import type { IFechamentoValeService } from "../interfaces/fechamento-vale.interfaces.js";
import { FechamentoValeRepository } from "../repositories/fechamento-vale.repository.js";
import { FechamentoValeService } from "../services/fechamento-vale.service.js";

// Monta o módulo do fechamento mensal dos vales. Aceita um service substituto, como o cargoRoutes
export function fechamentoValeRoutes(fechamentoService?: IFechamentoValeService): Router {
  const router = Router();

  const service = fechamentoService ?? new FechamentoValeService(new FechamentoValeRepository());
  const controller = new FechamentoValeController(service);

  // O RH confere, mas quem fecha, reabre e paga é o financeiro
  const podeVer = autorizar("ADMIN", "RH", "FINANCEIRO");
  const podeFechar = autorizar("ADMIN", "FINANCEIRO");

  router.get("/", autenticar, podeVer, controller.buscarMes.bind(controller));
  router.get("/historico", autenticar, podeVer, controller.historico.bind(controller));
  router.post("/", autenticar, podeFechar, controller.fechar.bind(controller));
  router.delete("/:id", autenticar, podeFechar, controller.reabrir.bind(controller));
  router.patch("/:id/pagamento", autenticar, podeFechar, controller.marcarPagamento.bind(controller));

  return router;
}
