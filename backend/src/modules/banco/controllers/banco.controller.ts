import type { Request, Response } from "express";
import type { IBancoService } from "../interfaces/banco.interfaces.js";

// Só a entrada e a saída HTTP. O req.usuario! é seguro: a rota passa pelo autenticar antes
export class BancoController {
  constructor(private readonly bancoService: IBancoService) {}

  async banco(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.bancoService.banco(req.query) });
  }

  async meuBanco(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.bancoService.meuBanco(req.usuario!.id) });
  }

  async definirInicio(req: Request, res: Response): Promise<Response> {
    await this.bancoService.definirInicio(req.params.colaboradorId, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }

  async listarAjustes(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.bancoService.listarAjustes(req.query) });
  }

  async criarAjuste(req: Request, res: Response): Promise<Response> {
    return res.status(201).json({ ok: true, data: await this.bancoService.criarAjuste(req.body, req.usuario!.id) });
  }

  async excluirAjuste(req: Request, res: Response): Promise<Response> {
    await this.bancoService.excluirAjuste(req.params.id, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
