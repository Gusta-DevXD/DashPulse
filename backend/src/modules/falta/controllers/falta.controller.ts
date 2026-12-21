import type { Request, Response } from "express";
import type { IFaltaService } from "../interfaces/falta.interfaces.js";

// Só faz a entrada e a saída HTTP. Validação e regras ficam no service,
// e os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class FaltaController {
  constructor(private readonly faltaService: IFaltaService) {}

  // Os filtros vêm da URL: ?colaboradorId=3&justificada=false
  async listar(req: Request, res: Response): Promise<Response> {
    const faltas = await this.faltaService.listar(req.query, req.usuario!.perfil);
    return res.status(200).json({ ok: true, data: faltas });
  }

  async buscarPorId(req: Request, res: Response): Promise<Response> {
    const falta = await this.faltaService.buscarPorId(req.params.id, req.usuario!.perfil);
    return res.status(200).json({ ok: true, data: falta });
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const falta = await this.faltaService.criar(req.body, req.usuario!.id);
    return res.status(201).json({ ok: true, data: falta });
  }

  async editar(req: Request, res: Response): Promise<Response> {
    const falta = await this.faltaService.editar(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: falta });
  }

  async excluir(req: Request, res: Response): Promise<Response> {
    await this.faltaService.excluir(req.params.id, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
