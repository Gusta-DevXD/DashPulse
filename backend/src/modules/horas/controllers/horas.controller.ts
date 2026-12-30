import type { Request, Response } from "express";
import type { IHorasService } from "../interfaces/horas.interfaces.js";

// Só a entrada e a saída HTTP; o período vem da URL.
// O req.usuario! é seguro: a rota passa pelo autenticar antes
export class HorasController {
  constructor(private readonly horasService: IHorasService) {}

  // ?colaboradorId=3&de=2026-11-01&ate=2026-11-30
  async espelho(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.horasService.espelho(req.query) });
  }

  // ?mes=2026-11
  async equipe(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.horasService.espelhoDaEquipe(req.query) });
  }

  // ?de=2026-11-01&ate=2026-11-30
  async meuEspelho(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.horasService.meuEspelho(req.usuario!.id, req.query) });
  }
}
