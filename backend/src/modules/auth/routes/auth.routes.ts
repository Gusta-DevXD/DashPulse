import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { IAuthService } from "../interfaces/auth.interfaces.js";
import { AuthController } from "../controllers/auth.controller.js";
import { AuthService } from "../services/auth.service.js";
import { HashProvider } from "../providers/hash.provider.js";
// Instâncias e middleware prontos, os mesmos que os outros módulos vão usar
import { autenticar, tokenProvider, usuarioRepository } from "../autenticar.js";

/**
 * Rotas de autenticação (SRP).
 * Configura as dependências e expõe o login e o usuário logado.
 */
export function authRoutes(authService?: IAuthService): Router {
  const router = Router();

  const service =
    authService ?? new AuthService(usuarioRepository, new HashProvider(), tokenProvider);

  const controller = new AuthController(service);

  const limiteLogin = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    skipSuccessfulRequests: true,
    message: { ok: false, error: "Muitas tentativas. Tente novamente em 15 minutos." },
  });

  // Pública: é aqui que o usuário consegue o token
  router.post("/login", limiteLogin, controller.login.bind(controller));

  // Protegida: só chega no controller se o autenticar deixar passar
  router.get("/me", autenticar, controller.me.bind(controller));

  return router;
}
