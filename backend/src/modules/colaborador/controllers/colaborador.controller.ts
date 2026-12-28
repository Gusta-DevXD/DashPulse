import type { Request, Response } from "express";
import type { IColaboradorService } from "../interfaces/colaborador.interfaces.js";

// Só faz a entrada e a saída HTTP. Validação e regras ficam no service,
// e os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class ColaboradorController {
  constructor(private readonly colaboradorService: IColaboradorService) {}

  // Os filtros vêm da URL: ?nome=ana&ativo=true&pagina=2&porPagina=20
  async listar(req: Request, res: Response): Promise<Response> {
    const pagina = await this.colaboradorService.listar(req.query, req.usuario!.perfil);
    return res.status(200).json({ ok: true, data: pagina });
  }

  async buscarPorId(req: Request, res: Response): Promise<Response> {
    const colaborador = await this.colaboradorService.buscarPorId(req.params.id, req.usuario!.perfil);
    return res.status(200).json({ ok: true, data: colaborador });
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const colaborador = await this.colaboradorService.criar(req.body, req.usuario!.id);
    return res.status(201).json({ ok: true, data: colaborador });
  }

  // 200 mesmo com erros na lista: eles vêm em data.erros, e nada foi gravado
  async importar(req: Request, res: Response): Promise<Response> {
    const importacao = await this.colaboradorService.importar(req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: importacao });
  }

  async editar(req: Request, res: Response): Promise<Response> {
    const colaborador = await this.colaboradorService.editar(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: colaborador });
  }

  async alterarSalario(req: Request, res: Response) {
    const colaborador = await this.colaboradorService.alterarSalario(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: colaborador });
  }

  async alterarStatus(req: Request, res: Response): Promise<Response> {
    const colaborador = await this.colaboradorService.alterarStatus(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: colaborador });
  }
}
