import { Router } from "express";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { AnexoController } from "../controllers/anexo.controller.js";
import type { IAnexoService } from "../interfaces/anexo.interfaces.js";
import { receberArquivo } from "../middlewares/receber-arquivo.middleware.js";
import { AnexoRepository } from "../repositories/anexo.repository.js";
import { AnexoService } from "../services/anexo.service.js";

// Monta o módulo de anexos. Aceita um service substituto, como o cargoRoutes
export function anexoRoutes(anexoService?: IAnexoService): Router {
  const router = Router();

  const service = anexoService ?? new AnexoService(new AnexoRepository());
  const controller = new AnexoController(service);

  // Atestado e ASO são dado de saúde; contrato e documentos têm CPF e salário (LGPD)
  const podeAcessar = autorizar("ADMIN", "RH");

  router.get("/", autenticar, podeAcessar, controller.listar.bind(controller));
  // O arquivo só é lido depois do login e do perfil: quem não pode não ocupa memória
  router.post("/", autenticar, podeAcessar, receberArquivo, controller.enviar.bind(controller));
  router.get("/:id/arquivo", autenticar, podeAcessar, controller.baixar.bind(controller));
  router.delete("/:id", autenticar, podeAcessar, controller.excluir.bind(controller));

  return router;
}
