import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { hojeNoBrasil } from "../../../shared/regras/datas.js";
import { statusDoExame } from "../../../shared/regras/exame.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { ExameSchema, FiltroExameSchema } from "../dto/exame.dto.js";
import type { Exame, ExameComStatus, IExameRepository, IExameService } from "../interfaces/exame.interfaces.js";

const COLABORADOR_INEXISTENTE = "23503"; // violação de chave estrangeira

// Regras dos exames: valida a entrada, calcula o status e traduz os erros do banco
export class ExameService implements IExameService {
  // Depende só da interface, não do SQL
  constructor(private readonly exameRepository: IExameRepository) {}

  async listar(filtro: unknown): Promise<ExameComStatus[]> {
    const { colaboradorId, status } = this.validar(FiltroExameSchema, filtro);
    const exames = (await this.exameRepository.listar(colaboradorId)).map((e) => this.comStatus(e));
    // O status não está no banco: o filtro é feito aqui
    return status ? exames.filter((e) => e.status === status) : exames;
  }

  async buscarPorId(id: unknown): Promise<ExameComStatus> {
    const exame = await this.exameRepository.buscarPorId(this.validar(IdSchema, id));
    if (!exame) throw this.naoEncontrado();
    return this.comStatus(exame);
  }

  async criar(dados: unknown, usuarioId: number): Promise<ExameComStatus> {
    const exame = this.validar(ExameSchema, dados);
    try {
      return this.comStatus(await this.exameRepository.criar(exame, usuarioId));
    } catch (erro) {
      throw this.traduzirColaborador(erro);
    }
  }

  async editar(id: unknown, dados: unknown, usuarioId: number): Promise<ExameComStatus> {
    const exameId = this.validar(IdSchema, id);
    const novosDados = this.validar(ExameSchema, dados);

    let exame: Exame | null;
    try {
      exame = await this.exameRepository.editar(exameId, novosDados, usuarioId);
    } catch (erro) {
      throw this.traduzirColaborador(erro);
    }
    if (!exame) throw this.naoEncontrado();
    return this.comStatus(exame);
  }

  async excluir(id: unknown, usuarioId: number): Promise<void> {
    const excluiu = await this.exameRepository.excluir(this.validar(IdSchema, id), usuarioId);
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

  private comStatus(exame: Exame): ExameComStatus {
    return { ...exame, status: statusDoExame(exame, hojeNoBrasil()) };
  }

  private naoEncontrado(): AppError {
    return new AppError(404, "EXAME_NAO_ENCONTRADO", "Exame não encontrado.");
  }

  // Igual ao CARGO_INVALIDO dos colaboradores: o erro está no corpo enviado.
  // Outros erros seguem como estão e viram 500 no errorHandler
  private traduzirColaborador(erro: unknown): unknown {
    if ((erro as { code?: unknown } | null)?.code !== COLABORADOR_INEXISTENTE) return erro;
    return new AppError(400, "COLABORADOR_INVALIDO", "Colaborador não encontrado.");
  }
}
