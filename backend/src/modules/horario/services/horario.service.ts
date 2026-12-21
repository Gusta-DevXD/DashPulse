import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { HorarioSchema, VinculoSchema } from "../dto/horario.dto.js";
import type { Horario, IHorarioRepository, IHorarioService } from "../interfaces/horario.interfaces.js";

// Códigos de erro do Postgres que viram 409 ou 400
const NOME_REPETIDO = "23505"; // violação de UNIQUE
const REFERENCIA = "23503"; // violação de chave estrangeira

// Regras dos horários: valida a entrada e traduz os erros do banco
export class HorarioService implements IHorarioService {
  // Depende só da interface, não do SQL
  constructor(private readonly horarioRepository: IHorarioRepository) {}

  listar(): Promise<Horario[]> {
    return this.horarioRepository.listar();
  }

  async buscarPorId(id: unknown): Promise<Horario> {
    const horario = await this.horarioRepository.buscarPorId(this.validar(IdSchema, id));
    if (!horario) throw this.naoEncontrado();
    return horario;
  }

  async criar(dados: unknown, usuarioId: number): Promise<Horario> {
    const horario = this.validar(HorarioSchema, dados);
    try {
      return await this.horarioRepository.criar(horario, usuarioId);
    } catch (erro) {
      throw this.traduzirNomeRepetido(erro);
    }
  }

  async editar(id: unknown, dados: unknown, usuarioId: number): Promise<Horario> {
    const horarioId = this.validar(IdSchema, id);
    const novosDados = this.validar(HorarioSchema, dados);
    let horario: Horario | null;
    try {
      horario = await this.horarioRepository.editar(horarioId, novosDados, usuarioId);
    } catch (erro) {
      throw this.traduzirNomeRepetido(erro);
    }
    if (!horario) throw this.naoEncontrado();
    return horario;
  }

  async excluir(id: unknown, usuarioId: number): Promise<void> {
    let excluiu: boolean;
    try {
      excluiu = await this.horarioRepository.excluir(this.validar(IdSchema, id), usuarioId);
    } catch (erro) {
      // O banco recusa o DELETE se algum colaborador usar o horário
      if (this.codigoDoBanco(erro) === REFERENCIA) {
        throw new AppError(409, "HORARIO_EM_USO", "Há colaboradores neste horário.");
      }
      throw erro;
    }
    if (!excluiu) throw this.naoEncontrado();
  }

  // Liga o colaborador a um horário (ou desliga, com null)
  async vincular(colaboradorId: unknown, dados: unknown, usuarioId: number): Promise<void> {
    const id = this.validar(IdSchema, colaboradorId);
    const { horarioId } = this.validar(VinculoSchema, dados);
    let achou: boolean;
    try {
      achou = await this.horarioRepository.vincular(id, horarioId, usuarioId);
    } catch (erro) {
      // O colaborador existe, mas o horário não
      if (this.codigoDoBanco(erro) === REFERENCIA) {
        throw new AppError(400, "HORARIO_INVALIDO", "Horário não encontrado.");
      }
      throw erro;
    }
    if (!achou) throw new AppError(404, "COLABORADOR_NAO_ENCONTRADO", "Colaborador não encontrado.");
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
    return new AppError(404, "HORARIO_NAO_ENCONTRADO", "Horário não encontrado.");
  }

  // Outros erros seguem como estão e viram 500 no errorHandler
  private traduzirNomeRepetido(erro: unknown): unknown {
    if (this.codigoDoBanco(erro) !== NOME_REPETIDO) return erro;
    return new AppError(409, "HORARIO_REPETIDO", "Já existe um horário com esse nome.");
  }

  // O pg coloca o código do Postgres na propriedade "code" do erro
  private codigoDoBanco(erro: unknown): unknown {
    return (erro as { code?: unknown } | null)?.code;
  }
}
