import type { CookieOptions, Request, Response } from "express";
import type { LoginInput } from "../dto/login.dto.js";
import type { IAuthService, ISenhaService, SessaoAberta } from "../interfaces/auth.interfaces.js";
import type { ISegundoFatorService } from "../interfaces/segundo-fator.interfaces.js";
import { DURACAO_APARELHO_MS } from "../../../shared/regras/segundo-fator.js";
import { DURACAO_SESSAO_MS } from "../services/auth.service.js";

const COOKIE = "refreshToken";
// HttpOnly: o JavaScript da página não lê. Path: só vai para as rotas de autenticação
const OPCOES_COOKIE: CookieOptions = { httpOnly: true, secure: true, sameSite: "strict", path: "/api/auth" };
// Um por usuário: duas pessoas no mesmo computador não apagam o registro uma da outra
const cookieDoAparelho = (usuarioId: number) => `aparelho_${usuarioId}`;

// O cookie-parser pode devolver um objeto (valor começado em "j:"): só aceita texto
function lerCookie(req: Request, nome: string): string | undefined {
  const valor: unknown = req.cookies?.[nome];
  return typeof valor === "string" ? valor : undefined;
}

/**
 * Controller de autenticação (SRP).
 * Responsável apenas por receber a requisição HTTP, chamar o serviço e retornar a resposta.
 */
export class AuthController {
  constructor(
    private readonly authService: IAuthService,
    private readonly senhaService: ISenhaService,
    private readonly segundoFator: ISegundoFatorService,
  ) {}

  // A resposta é sempre a mesma, exista o e-mail ou não
  esqueciSenha(req: Request, res: Response): Response {
    this.senhaService.pedirRedefinicao(req.body, req.ip);
    return res.status(200).json({ ok: true, data: null });
  }

  async definirSenha(req: Request, res: Response): Promise<Response> {
    await this.senhaService.definir(req.body, req.ip);
    return res.status(204).end();
  }

  // Devolve uma sessão nova: as anteriores caem junto com a senha antiga
  async trocarSenha(req: Request, res: Response): Promise<Response> {
    const sessao = await this.senhaService.trocar(req.usuario!.id, req.body, req.ip);
    return this.responderSessao(res, sessao);
  }

  async login(req: Request, res: Response): Promise<Response> {
    // Erros sobem para o errorHandler global (o Express 5 encaminha rejeições).
    const resultado = await this.authService.autenticar(
      req.body as LoginInput, req.ip, (usuarioId) => lerCookie(req, cookieDoAparelho(usuarioId)),
    );
    // Falta o código do e-mail: responde sem cookie e sem token
    if ("etapa" in resultado) return res.status(200).json({ ok: true, data: resultado });
    return this.responderSessao(res, resultado);
  }

  async confirmarCodigo(req: Request, res: Response): Promise<Response> {
    const { sessao, aparelho } = await this.authService.confirmarCodigo(req.body, req.ip);
    if (aparelho) {
      res.cookie(cookieDoAparelho(sessao.usuario.id), aparelho, { ...OPCOES_COOKIE, maxAge: DURACAO_APARELHO_MS });
    }
    return this.responderSessao(res, sessao);
  }

  async reenviarCodigo(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.segundoFator.reenviar(req.body, req.ip) });
  }

  async opcaoDoCodigo(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.segundoFator.opcao(req.usuario!.id) });
  }

  async mudarOpcaoDoCodigo(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.segundoFator.mudarOpcao(req.usuario!.id, req.body, req.ip) });
  }

  // Troca o cookie por um token de acesso novo e um cookie novo.
  // Na falha o cookie não é apagado: poderia apagar o que outra aba acabou de receber
  async refresh(req: Request, res: Response): Promise<Response> {
    const sessao = await this.authService.renovar(lerCookie(req, COOKIE), req.ip);
    return this.responderSessao(res, sessao);
  }

  // Devolve o usuário logado. O req.usuario já foi preenchido pelo autenticar
  me(req: Request, res: Response): Response {
    return res.status(200).json({ ok: true, data: req.usuario });
  }

  // Invalida o token usado e qualquer outro do mesmo usuário. 204: sem corpo
  async logout(req: Request, res: Response): Promise<Response> {
    await this.authService.logout(req.usuario!.id, req.ip);
    res.clearCookie(COOKIE, OPCOES_COOKIE);
    return res.status(204).end();
  }

  // O refreshToken sai no cookie; o resto, no corpo
  private responderSessao(res: Response, { refreshToken, ...data }: SessaoAberta): Response {
    res.cookie(COOKIE, refreshToken, { ...OPCOES_COOKIE, maxAge: DURACAO_SESSAO_MS });
    return res.status(200).json({ ok: true, data });
  }
}
