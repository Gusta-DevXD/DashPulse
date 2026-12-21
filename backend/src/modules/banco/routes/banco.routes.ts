import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { HorasRepository } from "../../horas/repositories/horas.repository.js";
import { HorasService } from "../../horas/services/horas.service.js";
import { BancoController } from "../controllers/banco.controller.js";
import type { IBancoService } from "../interfaces/banco.interfaces.js";
import { BancoRepository } from "../repositories/banco.repository.js";
import { BancoService } from "../services/banco.service.js";

// Monta o módulo do banco de horas. Aceita um service substituto, como o cargoRoutes
export function bancoRoutes(bancoService?: IBancoService): Router {
  const router = Router();

  const horas = new HorasService(new HorasRepository());
  const service = bancoService ?? new BancoService(new BancoRepository(), (id, de, ate) => horas.espelhoDoColaborador(id, de, ate));
  const controller = new BancoController(service);

  const podeConsultar = autorizar("ADMIN", "RH", "GESTOR");
  const podeAlterar = autorizar("ADMIN", "RH");

  router.get("/", autenticar, podeConsultar, controller.banco.bind(controller));
  router.get("/meu", autenticar, controller.meuBanco.bind(controller)); // só os próprios dados
  router.put("/inicio/:colaboradorId", autenticar, podeAlterar, controller.definirInicio.bind(controller));
  // Os lançamentos têm motivo: só quem altera vê
  router.get("/ajustes", autenticar, podeAlterar, controller.listarAjustes.bind(controller));
  router.post("/ajustes", autenticar, podeAlterar, controller.criarAjuste.bind(controller));
  router.delete("/ajustes/:id", autenticar, podeAlterar, controller.excluirAjuste.bind(controller));

  return router;
}
