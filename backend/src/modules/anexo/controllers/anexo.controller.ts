import type { Request, Response } from "express";
import type { IAnexoService } from "../interfaces/anexo.interfaces.js";

// Só faz a entrada e a saída HTTP. Validação e regras ficam no service,
// e os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class AnexoController {
  constructor(private readonly anexoService: IAnexoService) {}

  // ?colaboradorId=3, ?faltaId=5 ou ?exameId=7
  async listar(req: Request, res: Response): Promise<Response> {
    const anexos = await this.anexoService.listar(req.query);
    return res.status(200).json({ ok: true, data: anexos });
  }

  // O arquivo é o próprio corpo; o nome vem num cabeçalho e o destino, na URL
  async enviar(req: Request, res: Response): Promise<Response> {
    const arquivo = { corpo: req.body as unknown, formato: req.get("Content-Type"), nome: req.get("X-Nome-Arquivo") };
    const anexo = await this.anexoService.enviar(req.query, arquivo, req.usuario!.id);
    return res.status(201).json({ ok: true, data: anexo });
  }

  // Única resposta fora do envelope { ok, data }. "attachment": o navegador baixa, nunca
  // abre na página. O no-store e o nosniff já vêm do app.ts
  async baixar(req: Request, res: Response): Promise<Response> {
    const { nomeArquivo, formato, conteudo } = await this.anexoService.baixar(req.params.id, req.usuario!.id);
    res.attachment(nomeArquivo).type(formato);
    return res.status(200).send(conteudo);
  }

  async excluir(req: Request, res: Response): Promise<Response> {
    await this.anexoService.excluir(req.params.id, req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
