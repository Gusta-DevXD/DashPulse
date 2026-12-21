import type { Request, Response } from "express";
import type { IFeriadoService } from "../interfaces/feriado.interfaces.js";

// Só faz a entrada e a saída HTTP. Validação e regras ficam no service,
// e os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class FeriadoController {
  constructor(private readonly feriadoService: IFeriadoService) {}

  // O filtro vem da URL: ?ano=2026
  async listar(req: Request, res: Response): Promise<Response> {
    const feriados = await this.feriadoService.listar(req.query);
    return res.status(200).json({ ok: true, data: feriados });
  }

  async buscarPorId(req: Request, res: Response): Promise<Response> {
    const feriado = await this.feriadoService.buscarPorId(req.params.id);
    return res.status(200).json({ ok: true, data: feriado });
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const feriado = await this.feriadoService.criar(req.body, req.usuario!.id);
    return res.status(201).json({ ok: true, data: feriado });
  }

  async editar(req: Request, res: Response): Promise<Response> {
    const feriado = await this.feriadoService.editar(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: feriado });
  }

  async excluir(req: Request, res: Response): Promise<Response> {
    await this.feriadoService.excluir(req.params.id, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
