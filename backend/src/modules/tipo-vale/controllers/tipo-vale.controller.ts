import type { Request, Response } from "express";
import type { ITipoValeService } from "../interfaces/tipo-vale.interfaces.js";

// Só faz a entrada e a saída HTTP. Os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class TipoValeController {
  constructor(private readonly tipoValeService: ITipoValeService) {}

  async listar(_req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.tipoValeService.listar() });
  }

  async buscarPorId(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.tipoValeService.buscarPorId(req.params.id) });
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const tipo = await this.tipoValeService.criar(req.body, req.usuario!.id);
    return res.status(201).json({ ok: true, data: tipo });
  }

  async editar(req: Request, res: Response): Promise<Response> {
    const tipo = await this.tipoValeService.editar(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: tipo });
  }

  async excluir(req: Request, res: Response): Promise<Response> {
    await this.tipoValeService.excluir(req.params.id, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
