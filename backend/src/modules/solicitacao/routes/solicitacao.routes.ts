import { Router } from "express";
import { receberArquivo } from "../../../shared/arquivos/receber-arquivo.js";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { SolicitacaoController } from "../controllers/solicitacao.controller.js";
import type { ISolicitacaoService } from "../interfaces/solicitacao.interfaces.js";
import { SolicitacaoRepository } from "../repositories/solicitacao.repository.js";
import { SolicitacaoService } from "../services/solicitacao.service.js";

// Monta o módulo das solicitações (RF43). Aceita um service substituto, como o cargoRoutes
export function solicitacaoRoutes(solicitacaoService?: ISolicitacaoService): Router {
  const router = Router();

  const service = solicitacaoService ?? new SolicitacaoService(new SolicitacaoRepository());
  const controller = new SolicitacaoController(service);

  // Qualquer perfil pede, acompanha e cancela: cada um só alcança o que é seu
  router.get("/minhas", autenticar, controller.minhas.bind(controller));
  router.patch("/minhas/vistas", autenticar, controller.marcarVistas.bind(controller));
  router.post("/", autenticar, controller.pedir.bind(controller));
  // O arquivo só é lido depois do login. No download, o service confere se é a própria pessoa, ADMIN ou RH
  router.post("/atestados", autenticar, receberArquivo, controller.enviarAtestado.bind(controller));
  router.get("/:id/arquivo", autenticar, controller.baixarArquivo.bind(controller));
  router.patch("/:id/cancelamento", autenticar, controller.cancelar.bind(controller));

  // Quem responde é quem lança férias. O GESTOR fica de fora: o sistema não sabe quem é da equipe dele
  const equipe = autorizar("ADMIN", "RH");
  router.get("/", autenticar, equipe, controller.listar.bind(controller));
  router.patch("/:id/resposta", autenticar, equipe, controller.responder.bind(controller));

  return router;
}
