import type { Request, Response } from "express";
import type { ICargoService } from "../interfaces/cargo.interfaces.js";

// Só faz a entrada e a saída HTTP. Validação e regras ficam no service,
// e os erros sobem sozinhos para o errorHandler
export class CargoController {
  constructor(private readonly cargoService: ICargoService) {}

  async listar(_req: Request, res: Response): Promise<Response> {
    const cargos = await this.cargoService.listar();
    return res.status(200).json({ ok: true, data: cargos });
  }

  async buscarPorId(req: Request, res: Response): Promise<Response> {
    const cargo = await this.cargoService.buscarPorId(req.params.id);
    return res.status(200).json({ ok: true, data: cargo });
  }

  // O req.usuario! é seguro: a rota passa pelo autenticar antes de chegar aqui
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
