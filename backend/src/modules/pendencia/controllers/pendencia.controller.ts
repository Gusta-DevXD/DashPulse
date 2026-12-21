import type { Request, Response } from "express";
import type { IPendenciaService } from "../interfaces/pendencia.interfaces.js";

// Só a entrada e a saída HTTP; o prazo vem da URL: ?dias=30.
// O req.usuario! é seguro: a rota passa pelo autenticar antes
export class PendenciaController {
  constructor(private readonly pendenciaService: IPendenciaService) {}

  async listar(req: Request, res: Response): Promise<Response> {
    const pendencias = await this.pendenciaService.listar(req.query, req.usuario!.perfil);
    return res.status(200).json({ ok: true, data: pendencias });
  }
}
