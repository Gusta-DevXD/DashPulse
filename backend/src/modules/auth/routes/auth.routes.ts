import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { env } from "../../../config/env.js";
import type { IAuthService } from "../interfaces/auth.interfaces.js";
import { AuthController } from "../controllers/auth.controller.js";
import { AuthService } from "../services/auth.service.js";
import { UsuarioRepository } from "../repositories/usuario.repository.js";
import { HashProvider } from "../providers/hash.provider.js";
import { TokenProvider } from "../providers/token.provider.js";
import { criarAutenticar } from "../middlewares/autenticar.middleware.js";

/**
 * Rotas de autenticação (SRP).
 * Configura as dependências e expõe o login e o usuário logado.
 */
export function authRoutes(authService?: IAuthService): Router {
  const router = Router();

  // Criados uma vez e compartilhados entre o service e o middleware
  const usuarioRepository = new UsuarioRepository();
  const tokenProvider = new TokenProvider(env.JWT_SECRET);

  const service =
    authService ?? new AuthService(usuarioRepository, new HashProvider(), tokenProvider);

  const controller = new AuthController(service);

  // Monta o middleware injetando as dependências dele
  const autenticar = criarAutenticar(tokenProvider, usuarioRepository);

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
