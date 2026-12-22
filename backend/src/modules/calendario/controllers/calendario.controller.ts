import type { Request, Response } from "express";
import type { ICalendarioService } from "../interfaces/calendario.interfaces.js";

// Só a entrada e a saída HTTP; o mês vem da URL. O req.usuario! é seguro: a rota passa pelo autenticar
export class CalendarioController {
  constructor(private readonly calendarioService: ICalendarioService) {}

  async listar(req: Request, res: Response): Promise<Response> {
    const itens = await this.calendarioService.listar(req.query, req.usuario!);
    return res.status(200).json({ ok: true, data: itens });
  }
}
