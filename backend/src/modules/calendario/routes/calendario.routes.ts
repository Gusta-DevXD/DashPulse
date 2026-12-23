import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { CalendarioController } from "../controllers/calendario.controller.js";
import type { ICalendarioService } from "../interfaces/calendario.interfaces.js";
import { CalendarioRepository } from "../repositories/calendario.repository.js";
import { CalendarioService } from "../services/calendario.service.js";

// Monta o módulo do calendário. Aceita um service substituto, como o cargoRoutes
export function calendarioRoutes(calendarioService?: ICalendarioService): Router {
  const router = Router();

  const service = calendarioService ?? new CalendarioService(new CalendarioRepository());
  const controller = new CalendarioController(service);

  // Todos os perfis entram; o que cada um vê é decidido no service (fontesDo).
  // A lista explícita evita que um perfil novo entre sem ninguém decidir
  router.get("/", autenticar, autorizar("ADMIN", "RH", "GESTOR", "FINANCEIRO", "FUNCIONARIO"), controller.listar.bind(controller));

  return router;
}
