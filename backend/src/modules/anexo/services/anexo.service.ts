import { createHash } from "node:crypto";
import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { conferirPdf, type RecusaPdf } from "../../../shared/regras/pdf.js";
import { IdSchema } from "../../../shared/validation/id.js";
import {
  DestinoSchema, EnvioSchema, extensaoCombina, formatoDoConteudo, LIMITE_POR_REGISTRO, NomeArquivoSchema, type Destino,
} from "../dto/anexo.dto.js";
import type {
  Anexo, ArquivoAnexo, ArquivoRecebido, IAnexoRepository, IAnexoService, ValidarAnexo,
} from "../interfaces/anexo.interfaces.js";

const NAO_ENCONTRADO: Record<Destino["entidade"], string> = {
  Colaborador: "Colaborador não encontrado.",
  Falta: "Falta não encontrada.",
  Exame: "Exame não encontrado.",
};

// O que a pessoa pode fazer em cada recusa
const PDF_RECUSADO: Record<RecusaPdf, string> = {
  ATIVO: "Este PDF tem script, arquivo embutido ou ação automática. Abra o arquivo, use Imprimir > Salvar como PDF e envie a cópia.",
  PROTEGIDO: "Este PDF é protegido por senha ou restrição. Envie uma cópia sem proteção.",
  ILEGIVEL: "Não foi possível conferir este PDF. Abra o arquivo, use Imprimir > Salvar como PDF e envie a cópia.",
};

// Regras dos anexos: valida o destino, o nome e o conteúdo do arquivo antes de gravar
export class AnexoService implements IAnexoService {
  // Depende só da interface, não do SQL
  constructor(private readonly anexoRepository: IAnexoRepository) {}

  async listar(filtro: unknown): Promise<Anexo[]> {
    return this.anexoRepository.listar(this.validar(DestinoSchema, filtro));
  }

  async enviar(filtro: unknown, arquivo: ArquivoRecebido, usuarioId: number): Promise<Anexo> {
    const { destino, tipo } = this.validar(EnvioSchema, filtro);
    const nomeArquivo = this.validar(NomeArquivoSchema, this.decodificar(arquivo.nome));
    const { conteudo, formato } = this.conferir(arquivo, nomeArquivo);
    if (formato === "application/pdf") {
      const recusa = await conferirPdf(conteudo);
      if (recusa) throw new AppError(415, "PDF_RECUSADO", PDF_RECUSADO[recusa]);
    }

    // O hash identifica o arquivo na auditoria sem guardar o conteúdo lá
    const hash = createHash("sha256").update(conteudo).digest("hex");
    const anexo = { tipo, nomeArquivo, formato, tamanho: conteudo.length, hash, conteudo };
    return this.anexoRepository.criar(destino, anexo, usuarioId, this.regras(destino));
  }

  async baixar(id: unknown, usuarioId: number): Promise<ArquivoAnexo> {
    const arquivo = await this.anexoRepository.baixar(this.validar(IdSchema, id), usuarioId);
    if (!arquivo) throw this.naoEncontrado();
    return arquivo;
  }

  async excluir(id: unknown, usuarioId: number): Promise<void> {
    const excluiu = await this.anexoRepository.excluir(this.validar(IdSchema, id), usuarioId);
    if (!excluiu) throw this.naoEncontrado();
  }

  // Confere o conteúdo pelos primeiros bytes e se o formato informado e o nome combinam com ele
  private conferir({ corpo, formato: informado }: ArquivoRecebido, nome: string) {
    // Corpo vazio, ou lido como JSON pelo app.ts, não chega como Buffer
    if (!Buffer.isBuffer(corpo) || corpo.length === 0) throw new AppError(400, "ARQUIVO_VAZIO", "Envie o arquivo.");

    const formato = formatoDoConteudo(corpo);
    if (!formato) throw new AppError(415, "FORMATO_INVALIDO", "Envie um arquivo PDF, JPEG ou PNG.");

    const tipoInformado = informado?.split(";")[0]!.trim().toLowerCase(); // ignora o "; charset=..."
    if (tipoInformado !== formato || !extensaoCombina(nome, formato)) {
      throw new AppError(415, "FORMATO_INVALIDO", "O nome ou o formato do arquivo não combina com o conteúdo.");
    }
    return { conteudo: corpo, formato };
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

  // O navegador manda o nome com encodeURIComponent
  private decodificar(nome: string | undefined): string | undefined {
    try {
      return nome === undefined ? undefined : decodeURIComponent(nome);
    } catch {
      throw new AppError(400, "VALIDACAO_INVALIDA", "O nome do arquivo está mal codificado.");
    }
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
