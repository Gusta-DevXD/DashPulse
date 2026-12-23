import type { Request, Response } from "express";
import type { IMeuService } from "../interfaces/meu.interfaces.js";

// O usuário vem sempre do token, nunca da URL. O req.usuario! é seguro: a rota passa pelo autenticar antes
export class MeuController {
  constructor(private readonly meuService: IMeuService) {}

  async dados(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.meuService.dados(req.usuario!.id) });
  }

  async pendencias(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.meuService.pendencias(req.usuario!.id, req.query) });
  }
}
