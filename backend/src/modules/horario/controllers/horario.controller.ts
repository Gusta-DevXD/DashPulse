import type { Request, Response } from "express";
import type { IHorarioService } from "../interfaces/horario.interfaces.js";

// Só faz a entrada e a saída HTTP. Validação e regras ficam no service,
// e os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class HorarioController {
  constructor(private readonly horarioService: IHorarioService) {}

  async listar(_req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.horarioService.listar() });
  }

  async buscarPorId(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.horarioService.buscarPorId(req.params.id) });
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const horario = await this.horarioService.criar(req.body, req.usuario!.id);
    return res.status(201).json({ ok: true, data: horario });
  }

  async editar(req: Request, res: Response): Promise<Response> {
    const horario = await this.horarioService.editar(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: horario });
  }

  async excluir(req: Request, res: Response): Promise<Response> {
    await this.horarioService.excluir(req.params.id, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }

  async vincular(req: Request, res: Response): Promise<Response> {
    await this.horarioService.vincular(req.params.colaboradorId, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
