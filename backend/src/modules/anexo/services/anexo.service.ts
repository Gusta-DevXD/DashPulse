import type { z } from "zod";
import { conferirArquivo, type ArquivoRecebido } from "../../../shared/arquivos/conferir-arquivo.js";
import { AppError } from "../../../shared/errors/app-error.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { DestinoSchema, EnvioSchema, LIMITE_POR_REGISTRO, type Destino } from "../dto/anexo.dto.js";
import type { Anexo, ArquivoAnexo, IAnexoRepository, IAnexoService, ValidarAnexo } from "../interfaces/anexo.interfaces.js";

const NAO_ENCONTRADO: Record<Destino["entidade"], string> = {
  Colaborador: "Colaborador não encontrado.",
  Falta: "Falta não encontrada.",
  Exame: "Exame não encontrado.",
};

// Regras dos anexos: valida o destino e confere o arquivo antes de gravar
export class AnexoService implements IAnexoService {
  // Depende só da interface, não do SQL
  constructor(private readonly anexoRepository: IAnexoRepository) {}

  async listar(filtro: unknown): Promise<Anexo[]> {
    return this.anexoRepository.listar(this.validar(DestinoSchema, filtro));
  }

  async enviar(filtro: unknown, arquivo: ArquivoRecebido, usuarioId: number): Promise<Anexo> {
    const { destino, tipo } = this.validar(EnvioSchema, filtro);
    const anexo = { tipo, ...(await conferirArquivo(arquivo)) };
    return this.anexoRepository.criar(destino, anexo, usuarioId, this.regras(destino));
  }

  async baixar(id: unknown, usuarioId: number): Promise<ArquivoAnexo> {
    const arquivo = await this.anexoRepository.baixar(this.validar(IdSchema, id), usuarioId);
    if (!arquivo) throw this.naoEncontrado();
    return arquivo;
  }

  async excluir(id: unknown, usuarioId: number): Promise<void> {
    const excluiu = await this.anexoRepository.excluir(this.validar(IdSchema, id), usuarioId, ({ solicitacaoId }) => {
      // O arquivo é a prova do pedido: só sai quando a própria pessoa cancela
      if (solicitacaoId !== null) {
        throw new AppError(409, "ANEXO_DE_SOLICITACAO", "Este atestado faz parte de uma solicitação e não pode ser excluído.");
      }
    });
    if (!excluiu) throw this.naoEncontrado();
  }

  // O repository chama esta função dentro da transação, com o destino travado
  private regras(destino: Destino): ValidarAnexo {
    return ({ colaboradorId, quantidade }) => {
      if (colaboradorId === null) throw new AppError(404, "DESTINO_NAO_ENCONTRADO", NAO_ENCONTRADO[destino.entidade]);
      if (quantidade >= LIMITE_POR_REGISTRO) {
        throw new AppError(409, "LIMITE_ANEXOS", `O limite é de ${LIMITE_POR_REGISTRO} anexos. Exclua um para enviar outro.`);
      }
    };
  }

  // Valida com qualquer schema e responde 400 com a mensagem do primeiro problema
  private validar<T extends z.ZodType>(schema: T, valor: unknown): z.infer<T> {
    const resultado = schema.safeParse(valor);
    if (!resultado.success) {
      throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    }
    return resultado.data;
  }

  private naoEncontrado(): AppError {
    return new AppError(404, "ANEXO_NAO_ENCONTRADO", "Anexo não encontrado.");
  }
}
