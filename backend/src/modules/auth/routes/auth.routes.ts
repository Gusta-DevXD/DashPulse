import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { env } from "../../../config/env.js";
import type { IAuthService } from "../interfaces/auth.interfaces.js";
import { AuthController } from "../controllers/auth.controller.js";
import { AuthService } from "../services/auth.service.js";
import { UsuarioRepository } from "../repositories/usuario.repository.js";
import { HashProvider } from "../providers/hash.provider.js";
import { TokenProvider } from "../providers/token.provider.js";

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
      new TokenProvider(env.JWT_SECRET),
    );

  const controller = new AuthController(service);

  const limiteLogin = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    skipSuccessfulRequests: true,
    message: { ok: false, error: "Muitas tentativas. Tente novamente em 15 minutos." },
  });

  router.post("/login", limiteLogin, controller.login.bind(controller));

  return router;
}
