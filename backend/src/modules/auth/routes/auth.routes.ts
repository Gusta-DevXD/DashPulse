import { Router } from "express";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import type { IAuthService } from "../interfaces/auth.interfaces.js";
import { AuthController } from "../controllers/auth.controller.js";
import { AuthService } from "../services/auth.service.js";
import { HashProvider } from "../providers/hash.provider.js";
import { RefreshTokenProvider } from "../providers/refresh-token.provider.js";
import { SessaoRepository } from "../repositories/sessao.repository.js";
// Instâncias e middleware prontos, os mesmos que os outros módulos vão usar
import { autenticar, tokenProvider, usuarioRepository } from "../autenticar.js";

/**
 * Rotas de autenticação (SRP).
 * Configura as dependências e expõe o login e o usuário logado.
 */
export function authRoutes(authService?: IAuthService): Router {
  const router = Router();
  // Preenche o req.cookies, de onde vem o refresh token
  router.use(cookieParser());

  const service =
    authService ??
    new AuthService(
      usuarioRepository,
      new HashProvider(),
      tokenProvider,
      new SessaoRepository(),
      new RefreshTokenProvider(),
    );

  const controller = new AuthController(service);

  // Só as tentativas que falham contam
  const opcoes = {
    windowMs: 15 * 60 * 1000,
    skipSuccessfulRequests: true,
    message: { ok: false, error: "Muitas tentativas. Tente novamente em 15 minutos." },
  };
  const limitePorIp = rateLimit({ ...opcoes, limit: 5 });
  // Freia quem tenta a senha de uma mesma conta a partir de vários IPs
  const limitePorConta = rateLimit({
    ...opcoes,
    limit: 20,
    keyGenerator: (req) => String(req.body?.email ?? "").trim().toLowerCase(),
  });

  // Sem cookie não há token a adivinhar: é só alguém sem sessão abrindo o site, e não conta
  const limiteRefresh = rateLimit({ ...opcoes, limit: 30, skip: (req) => !req.cookies?.refreshToken });

  // Pública: é aqui que o usuário consegue o token
  router.post("/login", limitePorIp, limitePorConta, controller.login.bind(controller));
  // Pública: quem prova a identidade aqui é o cookie
  router.post("/refresh", limiteRefresh, controller.refresh.bind(controller));

  // Protegida: só chega no controller se o autenticar deixar passar
  router.get("/me", autenticar, controller.me.bind(controller));
  router.post("/logout", autenticar, controller.logout.bind(controller));

  return router;
}
