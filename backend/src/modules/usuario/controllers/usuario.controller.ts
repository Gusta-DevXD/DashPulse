import type { Request, Response } from "express";
import type { IUsuarioService } from "../interfaces/usuario.interfaces.js";

// Só faz a entrada e a saída HTTP. Validação e regras ficam no service
export class UsuarioController {
  constructor(private readonly usuarioService: IUsuarioService) {}

  async listar(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.usuarioService.listar(req.query) });
  }

  async buscarPorId(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.usuarioService.buscarPorId(req.params.id) });
  }

  async criar(req: Request, res: Response): Promise<Response> {
    const usuario = await this.usuarioService.criar(req.body, req.usuario!.id);
    return res.status(201).json({ ok: true, data: usuario });
  }

  async editar(req: Request, res: Response): Promise<Response> {
    const usuario = await this.usuarioService.editar(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: usuario });
  }

  async alterarStatus(req: Request, res: Response): Promise<Response> {
    const usuario = await this.usuarioService.alterarStatus(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: usuario });
  }

  async reenviarConvite(req: Request, res: Response): Promise<Response> {
    await this.usuarioService.reenviarConvite(req.params.id, req.usuario!.id);
    return res.status(204).end();
  }

  async listarAcessos(req: Request, res: Response): Promise<Response> {
    const pagina = await this.usuarioService.listarAcessos(req.params.id, req.query);
    return res.status(200).json({ ok: true, data: pagina });
  }
}
