import type { Request, Response } from "express";
import type { LoginInput } from "../dto/login.dto.js";
import type { IAuthService } from "../interfaces/auth.interfaces.js";

/**
 * Controller de autenticação (SRP).
 * Responsável apenas por receber a requisição HTTP, chamar o serviço e retornar a resposta.
 */
export class AuthController {
  constructor(private readonly authService: IAuthService) {}

  async login(req: Request, res: Response): Promise<Response> {
    // Erros sobem para o errorHandler global (o Express 5 encaminha rejeições).
    const resultado = await this.authService.autenticar(req.body as LoginInput);
    return res.status(200).json({ ok: true, data: resultado });
  }

  // Devolve o usuário logado. O req.usuario já foi preenchido pelo autenticar
  me(req: Request, res: Response): Response {
    return res.status(200).json({ ok: true, data: req.usuario });
  }
}
