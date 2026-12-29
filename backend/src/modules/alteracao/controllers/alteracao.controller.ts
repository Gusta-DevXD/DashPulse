import type { Request, Response } from "express";
import type { IAlteracaoService } from "../interfaces/alteracao.interfaces.js";

// Só a entrada e a saída HTTP. O req.usuario! é seguro: a rota passa pelo autenticar antes
export class AlteracaoController {
  constructor(private readonly alteracaoService: IAlteracaoService) {}

  async listar(req: Request, res: Response): Promise<Response> {
    const alteracoes = await this.alteracaoService.listar(req.usuario!.perfil);
    return res.status(200).json({ ok: true, data: alteracoes });
  }
}
