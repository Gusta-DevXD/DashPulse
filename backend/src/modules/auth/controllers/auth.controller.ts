import type { Request, Response } from "express";
import type { LoginInput } from "../dto/login.dto.js";
import type { IAuthService } from "../interfaces/auth.interfaces.js";
import { AuthError } from "../services/auth.service.js";

/**
 * Controller de autenticação (SRP).
 * Responsável apenas por receber a requisição HTTP, chamar o serviço e retornar a resposta.
 */
export class AuthController {
  constructor(private readonly authService: IAuthService) {}

  async login(req: Request, res: Response): Promise<Response> {
    try {
      const dados = req.body as LoginInput;

      const resultado = await this.authService.autenticar(dados);

      return res.status(200).json({
        ok: true,
        data: resultado,
      });
    } catch (error) {
      if (error instanceof AuthError) {
        if (error.codigo === "VALIDACAO_INVALIDA") {
          return res.status(400).json({
            ok: false,
            error: error.message,
          });
        }
        return res.status(401).json({
          ok: false,
          error: error.message,
        });
      }

      return res.status(500).json({
        ok: false,
        error: "Erro interno do servidor",
      });
    }
  }
}
