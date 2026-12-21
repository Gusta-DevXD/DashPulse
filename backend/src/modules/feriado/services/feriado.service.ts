import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { FeriadoSchema, FiltroFeriadoSchema } from "../dto/feriado.dto.js";
import type { Feriado, IFeriadoRepository, IFeriadoService } from "../interfaces/feriado.interfaces.js";

const DATA_REPETIDA = "23505"; // violação de UNIQUE no Postgres

// Regras dos feriados: valida a entrada e traduz os erros do banco
export class FeriadoService implements IFeriadoService {
  // Depende só da interface, não do SQL
  constructor(private readonly feriadoRepository: IFeriadoRepository) {}

  async listar(filtro: unknown): Promise<Feriado[]> {
    return this.feriadoRepository.listar(this.validar(FiltroFeriadoSchema, filtro).ano);
  }

  async buscarPorId(id: unknown): Promise<Feriado> {
    const feriado = await this.feriadoRepository.buscarPorId(this.validar(IdSchema, id));
    if (!feriado) throw this.naoEncontrado();
    return feriado;
  }

  async criar(dados: unknown, usuarioId: number): Promise<Feriado> {
    const feriado = this.validar(FeriadoSchema, dados);
    try {
      return await this.feriadoRepository.criar(feriado, usuarioId);
    } catch (erro) {
      throw this.traduzirDataRepetida(erro);
    }
  }

  async editar(id: unknown, dados: unknown, usuarioId: number): Promise<Feriado> {
    const feriadoId = this.validar(IdSchema, id);
    const novosDados = this.validar(FeriadoSchema, dados);
    try {
      const feriado = await this.feriadoRepository.editar(feriadoId, novosDados, usuarioId);
      if (!feriado) throw this.naoEncontrado();
      return feriado;
    } catch (erro) {
      throw this.traduzirDataRepetida(erro);
    }
  }

  async excluir(id: unknown, usuarioId: number): Promise<void> {
    const excluiu = await this.feriadoRepository.excluir(this.validar(IdSchema, id), usuarioId);
    if (!excluiu) throw this.naoEncontrado();
  }

  // Valida com qualquer schema e responde 400 com a mensagem do primeiro problema
  private validar<T extends z.ZodType>(schema: T, valor: unknown): z.infer<T> {
    const resultado = schema.safeParse(valor);
    if (!resultado.success) {
      throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    }
    return resultado.data;
  }

  // Outros erros seguem como estão e viram 500 no errorHandler. O AppError passa direto
  private traduzirDataRepetida(erro: unknown): unknown {
    // O pg coloca o código do Postgres na propriedade "code" do erro
    if ((erro as { code?: unknown } | null)?.code !== DATA_REPETIDA) return erro;
    return new AppError(409, "FERIADO_REPETIDO", "Já existe um feriado nessa data.");
  }

  private naoEncontrado(): AppError {
    return new AppError(404, "FERIADO_NAO_ENCONTRADO", "Feriado não encontrado.");
  }
}
