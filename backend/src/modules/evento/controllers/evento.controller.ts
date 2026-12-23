import type { Request, Response } from "express";
import type { IEventoService } from "../interfaces/evento.interfaces.js";

// Só faz a entrada e a saída HTTP. O req.usuario! é seguro: toda rota passa pelo autenticar
export class EventoController {
  constructor(private readonly eventoService: IEventoService) {}

  async listar(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.eventoService.listar(req.query) });
  }

  async listarConvidaveis(_req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.eventoService.listarConvidaveis() });
  }

  async buscarPorId(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.eventoService.buscarPorId(req.params.id) });
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const evento = await this.eventoService.criar(req.body, req.usuario!);
    return res.status(201).json({ ok: true, data: evento });
  }

  async editar(req: Request, res: Response): Promise<Response> {
    const evento = await this.eventoService.editar(req.params.id, req.body, req.usuario!);
    return res.status(200).json({ ok: true, data: evento });
  }

  async excluir(req: Request, res: Response): Promise<Response> {
    await this.eventoService.excluir(req.params.id, req.usuario!);
    return res.status(200).json({ ok: true, data: null });
  }
}
