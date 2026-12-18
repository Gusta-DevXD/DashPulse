import { Router } from "express";
import { env } from "../../../config/env.js";
import type { EnviadorEmail } from "../../../shared/email/enviador.js";
import { autenticar } from "../../auth/autenticar.js";
import { autorizar } from "../../auth/middlewares/autorizar.middleware.js";
import { LinkSenha } from "../../auth/providers/link-senha.provider.js";
import { RefreshTokenProvider } from "../../auth/providers/refresh-token.provider.js";
import { SenhaRepository } from "../../auth/repositories/senha.repository.js";
import { UsuarioController } from "../controllers/usuario.controller.js";
import type { IUsuarioService } from "../interfaces/usuario.interfaces.js";
import { UsuarioGestaoRepository } from "../repositories/usuario.repository.js";
import { Convite } from "../services/convite.js";
import { UsuarioService } from "../services/usuario.service.js";

// Monta o módulo de usuários (RF04 e RF06)
export function usuarioRoutes(email: EnviadorEmail, usuarioService?: IUsuarioService): Router {
  const router = Router();

  const links = new LinkSenha(new SenhaRepository(), new RefreshTokenProvider(), env.APP_URL);
  const service = usuarioService ?? new UsuarioService(new UsuarioGestaoRepository(), new Convite(links, email));
  const controller = new UsuarioController(service);

  const soAdmin = autorizar("ADMIN");

  // Não há DELETE: usuário é só desativado, para o histórico continuar apontando para alguém
  router.get("/", autenticar, soAdmin, controller.listar.bind(controller));
  router.get("/:id", autenticar, soAdmin, controller.buscarPorId.bind(controller));
  router.post("/", autenticar, soAdmin, controller.criar.bind(controller));
  router.put("/:id", autenticar, soAdmin, controller.editar.bind(controller));
  router.patch("/:id/status", autenticar, soAdmin, controller.alterarStatus.bind(controller));
  router.post("/:id/convite", autenticar, soAdmin, controller.reenviarConvite.bind(controller));
  router.get("/:id/acessos", autenticar, soAdmin, controller.listarAcessos.bind(controller));

  return router;
}
