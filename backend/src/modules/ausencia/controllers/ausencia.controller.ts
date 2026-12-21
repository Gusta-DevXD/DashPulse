import type { Request, Response } from "express";
import type { IAusenciaService } from "../interfaces/ausencia.interfaces.js";

// Só faz a entrada e a saída HTTP. Validação e regras ficam no service,
// e os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class AusenciaController {
  constructor(private readonly ausenciaService: IAusenciaService) {}

  // Os filtros vêm da URL: ?colaboradorId=3&tipo=FERIAS
  async listar(req: Request, res: Response): Promise<Response> {
    const ausencias = await this.ausenciaService.listar(req.query, req.usuario!.perfil);
    return res.status(200).json({ ok: true, data: ausencias });
  }

  async buscarPorId(req: Request, res: Response): Promise<Response> {
    const ausencia = await this.ausenciaService.buscarPorId(req.params.id, req.usuario!.perfil);
    return res.status(200).json({ ok: true, data: ausencia });
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const ausencia = await this.ausenciaService.criar(req.body, req.usuario!.id);
    return res.status(201).json({ ok: true, data: ausencia });
  }

  async editar(req: Request, res: Response): Promise<Response> {
    const ausencia = await this.ausenciaService.editar(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: ausencia });
  }

  async excluir(req: Request, res: Response): Promise<Response> {
    await this.ausenciaService.excluir(req.params.id, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
