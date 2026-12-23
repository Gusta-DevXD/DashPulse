import type { Request, Response } from "express";
import type { IFechamentoValeService } from "../interfaces/fechamento-vale.interfaces.js";

// Só faz a entrada e a saída HTTP. Os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class FechamentoValeController {
  constructor(private readonly service: IFechamentoValeService) {}

  // ?mes=2027-01: a prévia, ou o mês fechado
  async buscarMes(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.service.buscarMes(req.query) });
  }

  async historico(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.service.historico(req.query) });
  }

  async fechar(req: Request, res: Response): Promise<Response> {
    return res.status(201).json({ ok: true, data: await this.service.fechar(req.body, req.usuario!.id) });
  }

  async reabrir(req: Request, res: Response): Promise<Response> {
    await this.service.reabrir(req.params.id, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }

  async marcarPagamento(req: Request, res: Response): Promise<Response> {
    const mes = await this.service.marcarPagamento(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: mes });
  }
}
