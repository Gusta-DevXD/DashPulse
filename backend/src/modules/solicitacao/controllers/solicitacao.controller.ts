import type { Request, Response } from "express";
import type { ISolicitacaoService } from "../interfaces/solicitacao.interfaces.js";

// Só faz a entrada e a saída HTTP. Os erros sobem sozinhos para o errorHandler.
// O req.usuario! é seguro: toda rota passa pelo autenticar antes de chegar aqui
export class SolicitacaoController {
  constructor(private readonly solicitacaoService: ISolicitacaoService) {}

  // ?status=ABERTA
  async listar(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.solicitacaoService.listar(req.query, req.usuario!.id) });
  }

  async minhas(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.solicitacaoService.minhas(req.usuario!.id) });
  }

  async pedir(req: Request, res: Response): Promise<Response> {
    return res.status(201).json({ ok: true, data: await this.solicitacaoService.pedir(req.body, req.usuario!.id) });
  }

  // O arquivo é o próprio corpo; o nome vem num cabeçalho e as datas, na URL
  async enviarAtestado(req: Request, res: Response): Promise<Response> {
    const arquivo = { corpo: req.body as unknown, formato: req.get("Content-Type"), nome: req.get("X-Nome-Arquivo") };
    const solicitacao = await this.solicitacaoService.enviarAtestado(req.query, arquivo, req.usuario!.id);
    return res.status(201).json({ ok: true, data: solicitacao });
  }

  // Fora do envelope { ok, data }, como o download de anexo. "attachment": o navegador baixa, nunca abre na página
  async baixarArquivo(req: Request, res: Response): Promise<Response> {
    const { nomeArquivo, formato, conteudo } = await this.solicitacaoService.baixarArquivo(req.params.id, req.usuario!);
    res.attachment(nomeArquivo).type(formato);
    return res.status(200).send(conteudo);
  }

  async cancelar(req: Request, res: Response): Promise<Response> {
    return res.status(200).json({ ok: true, data: await this.solicitacaoService.cancelar(req.params.id, req.usuario!.id) });
  }

  async responder(req: Request, res: Response): Promise<Response> {
    const solicitacao = await this.solicitacaoService.responder(req.params.id, req.body, req.usuario!.id);
    return res.status(200).json({ ok: true, data: solicitacao });
  }

  async marcarVistas(req: Request, res: Response): Promise<Response> {
    await this.solicitacaoService.marcarVistas(req.usuario!.id);
    return res.status(200).json({ ok: true, data: null });
  }
}
