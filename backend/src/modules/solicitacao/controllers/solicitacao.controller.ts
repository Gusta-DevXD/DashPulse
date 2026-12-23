import type { Request, Response } from "express";
import type { ISolicitacaoService } from "../interfaces/solicitacao.interfaces.js";

// Só faz a entrada e a saída HTTP. Os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class SolicitacaoController {
  constructor(private readonly solicitacaoService: ISolicitacaoService) {}

  // ?status=ABERTA
  async listar(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.solicitacaoService.listar(req.query, req.usuario!.id) });
  }

  async minhas(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.solicitacaoService.minhas(req.usuario!.id) });
  }

  async pedir(req: Request, res: Response): Promise<Response> {
    return res.status(201).json({ ok: true, data: await this.solicitacaoService.pedir(req.body, req.usuario!.id) });
  }

  async cancelar(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.solicitacaoService.cancelar(req.params.id, req.usuario!.id) });
  }

  async responder(req: Request, res: Response): Promise<Response> {
    const solicitacao = await this.solicitacaoService.responder(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: solicitacao });
  }

  async marcarVistas(req: Request, res: Response): Promise<Response> {
    await this.solicitacaoService.marcarVistas(req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
