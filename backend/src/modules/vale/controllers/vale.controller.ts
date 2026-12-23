import type { Request, Response } from "express";
import type { IValeService } from "../interfaces/vale.interfaces.js";

// Só faz a entrada e a saída HTTP. Os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class ValeController {
  constructor(private readonly valeService: IValeService) {}

  // O filtro vem da URL: ?colaboradorId=3
  async listar(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.valeService.listar(req.query) });
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const vale = await this.valeService.criar(req.body, req.usuario!.id);
    return res.status(201).json({ ok: true, data: vale });
  }

  async editar(req: Request, res: Response): Promise<Response> {
    const vale = await this.valeService.editar(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: vale });
  }

  async excluir(req: Request, res: Response): Promise<Response> {
    await this.valeService.excluir(req.params.id, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
