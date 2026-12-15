import { Router } from "express";
import type { IAuthService } from "../interfaces/auth.interfaces";
import { AuthController } from "../controllers/auth.controller";
import { AuthService } from "../services/auth.service";
import { UsuarioRepository } from "../repositories/usuario.repository";
import { HashProvider } from "../providers/hash.provider";
import { TokenProvider } from "../providers/token.provider";

/**
 * Rotas de autenticação (SRP).
 * Configura as dependências e expõe a rota de login.
 */
export function authRoutes(authService?: IAuthService): Router {
  const router = Router();

  const service =
    authService ??
    new AuthService(
      new UsuarioRepository(),
      new HashProvider(),
      new TokenProvider(),
    );

  const controller = new AuthController(service);

  router.post("/login", controller.login.bind(controller));

  return router;
}
