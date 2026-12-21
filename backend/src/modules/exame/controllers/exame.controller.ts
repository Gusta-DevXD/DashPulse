import type { Request, Response } from "express";
import type { IExameService } from "../interfaces/exame.interfaces.js";

// Só faz a entrada e a saída HTTP. Validação e regras ficam no service,
// e os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class ExameController {
  constructor(private readonly exameService: IExameService) {}

  // Os filtros vêm da URL: ?colaboradorId=3&status=VENCIDO
  async listar(req: Request, res: Response): Promise<Response> {
    const exames = await this.exameService.listar(req.query);
    return res.status(200).json({ ok: true, data: exames });
  }

  async buscarPorId(req: Request, res: Response): Promise<Response> {
    const exame = await this.exameService.buscarPorId(req.params.id);
    return res.status(200).json({ ok: true, data: exame });
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const exame = await this.exameService.criar(req.body, req.usuario!.id);
    return res.status(201).json({ ok: true, data: exame });
  }

  async editar(req: Request, res: Response): Promise<Response> {
    const exame = await this.exameService.editar(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: exame });
  }

  async excluir(req: Request, res: Response): Promise<Response> {
    await this.exameService.excluir(req.params.id, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
