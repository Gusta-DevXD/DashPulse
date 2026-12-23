import type { Request, Response } from "express";
import type { ICargoService } from "../interfaces/cargo.interfaces.js";

// Só faz a entrada e a saída HTTP. Validação e regras ficam no service,
// e os erros sobem sozinhos para o errorHandler
export class CargoController {
  constructor(private readonly cargoService: ICargoService) {}

  // O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
  async listar(req: Request, res: Response): Promise<Response> {
    const cargos = await this.cargoService.listar(req.usuario!.perfil);
    return res.status(200).json({ ok: true, data: cargos });
  }

  async buscarPorId(req: Request, res: Response): Promise<Response> {
    const cargo = await this.cargoService.buscarPorId(req.params.id, req.usuario!.perfil);
    return res.status(200).json({ ok: true, data: cargo });
  }

  async historico(req: Request, res: Response): Promise<Response> {
    const historico = await this.cargoService.historico(req.params.id);
    return res.status(200).json({ ok: true, data: historico });
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const cargo = await this.cargoService.criar(req.body, req.usuario!.id);
    return res.status(201).json({ ok: true, data: cargo });
  }

  async editar(req: Request, res: Response): Promise<Response> {
    const cargo = await this.cargoService.editar(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: cargo });
  }

  async excluir(req: Request, res: Response): Promise<Response> {
    await this.cargoService.excluir(req.params.id, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
