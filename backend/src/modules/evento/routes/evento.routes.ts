import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { EventoController } from "../controllers/evento.controller.js";
import type { IEventoService } from "../interfaces/evento.interfaces.js";
import { EventoRepository } from "../repositories/evento.repository.js";
import { EventoService } from "../services/evento.service.js";

// Monta o módulo de reuniões (RF40). Aceita um service substituto, como o cargoRoutes
export function eventoRoutes(eventoService?: IEventoService): Router {
  const router = Router();

  const service = eventoService ?? new EventoService(new EventoRepository());
  const controller = new EventoController(service);

  // Quem marca reuniões. Os outros perfis veem só as suas, no calendário (/api/calendario).
  // O GESTOR altera só as que criou: essa regra fica no service
  const marcaReunioes = autorizar("ADMIN", "RH", "GESTOR");

  router.get("/", autenticar, marcaReunioes, controller.listar.bind(controller));
  // Antes do "/:id", senão "convidaveis" seria lido como um id
  router.get("/convidaveis", autenticar, marcaReunioes, controller.listarConvidaveis.bind(controller));
  router.get("/:id", autenticar, marcaReunioes, controller.buscarPorId.bind(controller));
  router.post("/", autenticar, marcaReunioes, controller.criar.bind(controller));
  router.put("/:id", autenticar, marcaReunioes, controller.editar.bind(controller));
  router.delete("/:id", autenticar, marcaReunioes, controller.excluir.bind(controller));

  return router;
}
