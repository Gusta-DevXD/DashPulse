import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { MarcacaoController } from "../controllers/marcacao.controller.js";
import type { IMarcacaoService } from "../interfaces/marcacao.interfaces.js";
import { MarcacaoRepository } from "../repositories/marcacao.repository.js";
import { MarcacaoService } from "../services/marcacao.service.js";

// Monta o módulo de marcações. Aceita um service substituto, como o cargoRoutes
export function marcacaoRoutes(marcacaoService?: IMarcacaoService): Router {
  const router = Router();

  const service = marcacaoService ?? new MarcacaoService(new MarcacaoRepository());
  const controller = new MarcacaoController(service);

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
