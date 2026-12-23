import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { MeuController } from "../controllers/meu.controller.js";
import type { IMeuService } from "../interfaces/meu.interfaces.js";
import { MeuRepository } from "../repositories/meu.repository.js";
import { MeuService } from "../services/meu.service.js";

// Monta o módulo dos próprios dados (RF42). Aceita um service substituto, como o cargoRoutes
export function meuRoutes(meuService?: IMeuService): Router {
  const router = Router();

  const service = meuService ?? new MeuService(new MeuRepository());
  const controller = new MeuController(service);

  // Qualquer perfil: cada um só recebe o que é seu
  router.get("/dados", autenticar, controller.dados.bind(controller));
  router.get("/pendencias", autenticar, controller.pendencias.bind(controller));

  return router;
}
