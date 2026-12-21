import type { Request, Response } from "express";
import type { IMarcacaoService } from "../interfaces/marcacao.interfaces.js";

// Só faz a entrada e a saída HTTP. Validação e regras ficam no service,
// e os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class MarcacaoController {
  constructor(private readonly marcacaoService: IMarcacaoService) {}

  // O filtro vem da URL: ?colaboradorId=3&de=2026-11-01&ate=2026-11-30
  async listar(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.marcacaoService.listar(req.query) });
  }

  async buscarPorId(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.marcacaoService.buscarPorId(req.params.id) });
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const marcacao = await this.marcacaoService.criar(req.body, req.usuario!.id);
    return res.status(201).json({ ok: true, data: marcacao });
  }

  async editar(req: Request, res: Response): Promise<Response> {
    const marcacao = await this.marcacaoService.editar(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: marcacao });
  }

  async excluir(req: Request, res: Response): Promise<Response> {
    await this.marcacaoService.excluir(req.params.id, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
