import { Router, type Request, type Response } from "express";
import cookieParser from "cookie-parser";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { env } from "../../../config/env.js";
import type { EnviadorEmail } from "../../../shared/email/enviador.js";
import { ContadorNoBanco, esperarDevolucao } from "../../../shared/limites/contador.js";
import { AuthController } from "../controllers/auth.controller.js";
import { AuthService } from "../services/auth.service.js";
import { LinkSenha } from "../providers/link-senha.provider.js";
import { HashProvider } from "../providers/hash.provider.js";
import { RefreshTokenProvider } from "../providers/refresh-token.provider.js";
import { SessaoRepository } from "../repositories/sessao.repository.js";
import { SenhaRepository } from "../repositories/senha.repository.js";
import { SegundoFatorRepository } from "../repositories/segundo-fator.repository.js";
import { SegundoFatorService } from "../services/segundo-fator.service.js";
import { SenhaService } from "../services/senha.service.js";
// Instâncias e middleware prontos, os mesmos que os outros módulos vão usar
import { autenticar, tokenProvider, usuarioRepository } from "../autenticar.js";

/**
 * Rotas de autenticação (SRP).
 * Configura as dependências e expõe o login e o usuário logado.
 */
export function authRoutes(email: EnviadorEmail): Router {
  const router = Router();
  // Preenche o req.cookies, de onde vem o refresh token
  router.use(cookieParser());

  const hash = new HashProvider();
  const aleatorio = new RefreshTokenProvider(); // também gera o token dos links de senha
  const segundoFator = new SegundoFatorService(new SegundoFatorRepository(), aleatorio, hash, email, env.JWT_SECRET);
  const service = new AuthService(usuarioRepository, hash, tokenProvider, new SessaoRepository(), aleatorio, segundoFator);
  const senhaRepository = new SenhaRepository();
  const links = new LinkSenha(senhaRepository, aleatorio, env.APP_URL);
  const senhas = new SenhaService(senhaRepository, hash, aleatorio, links, email, service);

  const controller = new AuthController(service, senhas, segundoFator);

  // Só as tentativas que falham contam. A vaga é ocupada na chegada e volta no sucesso
  const opcoes = {
    windowMs: 15 * 60 * 1000,
    skipSuccessfulRequests: true,
    // O 429 também devolve a vaga: nele, nenhuma senha foi testada
    requestWasSuccessful: (_req: Request, res: Response) => res.statusCode < 400 || res.statusCode === 429,
    message: { ok: false, error: "Muitas tentativas. Tente novamente em 15 minutos." },
  };
  const conta = (req: Request) => String(req.body?.email ?? "").trim().toLowerCase();
  // Quem erra a senha trava só a própria conta naquele IP, e não os colegas do escritório
  const limitePorContaEIp = rateLimit({
    ...opcoes,
    limit: 5,
    store: new ContadorNoBanco("login-conta-ip"),
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? "")} ${conta(req)}`,
  });
  // Freia quem testa senhas em muitas contas a partir de um IP
  const limitePorIp = rateLimit({ ...opcoes, limit: 30, store: new ContadorNoBanco("login-ip") });
  // Freia quem tenta a senha de uma mesma conta a partir de vários IPs
  const limitePorConta = rateLimit({
    ...opcoes, limit: 20, store: new ContadorNoBanco("login-conta"), keyGenerator: conta,
  });

  // Sem cookie não há token a adivinhar: é só alguém sem sessão abrindo o site, e não conta.
  // Fica na memória: o token é longo demais para adivinhar, e a rota é chamada o tempo todo
  const limiteRefresh = rateLimit({ ...opcoes, limit: 30, skip: (req) => !req.cookies?.refreshToken });

  // Pedido de link: conta toda tentativa, porque todas respondem 200
  const todas = { ...opcoes, skipSuccessfulRequests: false };
  const limiteEsqueciIp = rateLimit({ ...todas, limit: 10, store: new ContadorNoBanco("esqueci-ip") });
  const limiteEsqueciConta = rateLimit({
    ...todas, limit: 3, store: new ContadorNoBanco("esqueci-conta"), keyGenerator: conta,
  });
  const limiteDefinir = rateLimit({ ...opcoes, limit: 10, store: new ContadorNoBanco("definir-senha") });
  // Freia quem, com a sessão de outra pessoa, tenta adivinhar a senha atual
  const limiteTrocar = rateLimit({
    ...opcoes, limit: 5, store: new ContadorNoBanco("trocar-senha"), keyGenerator: (req) => String(req.usuario!.id),
  });

  // Públicas: quem esqueceu a senha ou foi convidado ainda não entra
  router.post("/esqueci-senha", limiteEsqueciIp, limiteEsqueciConta, controller.esqueciSenha.bind(controller));
  router.post("/definir-senha", esperarDevolucao, limiteDefinir, controller.definirSenha.bind(controller));
  router.post("/senha", autenticar, esperarDevolucao, limiteTrocar, controller.trocarSenha.bind(controller));

  // Pública: é aqui que o usuário consegue o token
  // O limite por IP vem primeiro: um IP barrado não cria contagem para cada e-mail que inventa
  router.post("/login", esperarDevolucao, limitePorIp, limitePorContaEIp, limitePorConta, controller.login.bind(controller));
  // Públicas: quem prova a senha já conferida é o desafio, longo demais para adivinhar.
  // Os limites de erros e de envios são por conta e ficam no repositório
  router.post("/login/codigo", controller.confirmarCodigo.bind(controller));
  router.post("/login/reenviar", controller.reenviarCodigo.bind(controller));
  // Pública: quem prova a identidade aqui é o cookie
  router.post("/refresh", limiteRefresh, controller.refresh.bind(controller));

  // Protegida: só chega no controller se o autenticar deixar passar
  router.get("/me", autenticar, controller.me.bind(controller));
  router.post("/logout", autenticar, controller.logout.bind(controller));
  // Minha conta. A mudança confere a senha atual, no mesmo limite da troca de senha
  router.get("/segundo-fator", autenticar, controller.opcaoDoCodigo.bind(controller));
  router.put("/segundo-fator", autenticar, esperarDevolucao, limiteTrocar, controller.mudarOpcaoDoCodigo.bind(controller));

  return router;
}
