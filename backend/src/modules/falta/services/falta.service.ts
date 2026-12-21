import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { IdSchema } from "../../../shared/validation/id.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import { FaltaSchema, FiltroFaltaSchema, type FaltaInput } from "../dto/falta.dto.js";
import type { Falta, FaltaConsulta, IFaltaRepository, IFaltaService, ValidarFalta } from "../interfaces/falta.interfaces.js";

// Regras das faltas: valida a entrada, decide o que o banco encontrou
// na transação e esconde o motivo de quem não pode ver
export class FaltaService implements IFaltaService {
  // Depende só da interface, não do SQL
  constructor(private readonly faltaRepository: IFaltaRepository) {}

  async listar(filtro: unknown, perfil: Perfil): Promise<FaltaConsulta[]> {
    const faltas = await this.faltaRepository.listar(this.validar(FiltroFaltaSchema, filtro));
    return faltas.map((f) => this.paraConsulta(f, perfil));
  }

  async buscarPorId(id: unknown, perfil: Perfil): Promise<FaltaConsulta> {
    const falta = await this.faltaRepository.buscarPorId(this.validar(IdSchema, id));
    if (!falta) throw this.naoEncontrada();
    return this.paraConsulta(falta, perfil);
  }

  async criar(dados: unknown, usuarioId: number): Promise<Falta> {
    const falta = this.validar(FaltaSchema, dados);
    return this.faltaRepository.criar(falta, usuarioId, this.regras(falta));
  }

  async editar(id: unknown, dados: unknown, usuarioId: number): Promise<Falta> {
    const faltaId = this.validar(IdSchema, id);
    const novosDados = this.validar(FaltaSchema, dados);

    const falta = await this.faltaRepository.editar(faltaId, novosDados, usuarioId, this.regras(novosDados));
    if (!falta) throw this.naoEncontrada();
    return falta;
  }

  async excluir(id: unknown, usuarioId: number): Promise<void> {
    const excluiu = await this.faltaRepository.excluir(this.validar(IdSchema, id), usuarioId);
    if (!excluiu) throw this.naoEncontrada();
  }

  // O repository chama esta função dentro da transação, com o colaborador travado
  private regras(dados: FaltaInput): ValidarFalta {
    return ({ admissao, duplicada, emAusencia }) => {
      if (!admissao) throw new AppError(400, "COLABORADOR_INVALIDO", "Colaborador não encontrado.");
      // No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
      if (dados.data < admissao) {
        throw new AppError(400, "ANTES_DA_ADMISSAO", "A falta não pode ser antes da admissão.");
      }
      if (duplicada) throw new AppError(409, "FALTA_DUPLICADA", "Já há uma falta registrada nesse dia.");
      if (emAusencia) {
        throw new AppError(409, "FALTA_EM_AUSENCIA", "Nesse dia há férias ou afastamento registrado.");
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

  // O motivo pode ser de saúde (atestado): o GESTOR não recebe
  private paraConsulta(falta: Falta, perfil: Perfil): FaltaConsulta {
    if (perfil !== "GESTOR") return falta;
    const { motivo: _, ...semMotivo } = falta;
    return semMotivo;
  }

  private naoEncontrada(): AppError {
    return new AppError(404, "FALTA_NAO_ENCONTRADA", "Falta não encontrada.");
  }
}
