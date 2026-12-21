import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { diasEntre } from "../../../shared/regras/datas.js";
import { IdSchema } from "../../../shared/validation/id.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import { AusenciaSchema, FiltroAusenciaSchema, type AusenciaInput } from "../dto/ausencia.dto.js";
import type {
  Ausencia, AusenciaComDias, AusenciaConsulta, IAusenciaRepository, IAusenciaService, ValidarAusencia,
} from "../interfaces/ausencia.interfaces.js";

// Regras das férias e afastamentos: valida a entrada, decide o que o banco
// encontrou na transação e esconde o motivo de quem não pode ver
export class AusenciaService implements IAusenciaService {
  // Depende só da interface, não do SQL
  constructor(private readonly ausenciaRepository: IAusenciaRepository) {}

  async listar(filtro: unknown, perfil: Perfil): Promise<AusenciaConsulta[]> {
    const ausencias = await this.ausenciaRepository.listar(this.validar(FiltroAusenciaSchema, filtro));
    return ausencias.map((a) => this.paraConsulta(a, perfil));
  }

  async buscarPorId(id: unknown, perfil: Perfil): Promise<AusenciaConsulta> {
    const ausencia = await this.ausenciaRepository.buscarPorId(this.validar(IdSchema, id));
    if (!ausencia) throw this.naoEncontrada();
    return this.paraConsulta(ausencia, perfil);
  }

  async criar(dados: unknown, usuarioId: number): Promise<AusenciaComDias> {
    const ausencia = this.validar(AusenciaSchema, dados);
    return this.comDias(await this.ausenciaRepository.criar(ausencia, usuarioId, this.regras(ausencia)));
  }

  async editar(id: unknown, dados: unknown, usuarioId: number): Promise<AusenciaComDias> {
    const ausenciaId = this.validar(IdSchema, id);
    const novosDados = this.validar(AusenciaSchema, dados);

    const ausencia = await this.ausenciaRepository.editar(ausenciaId, novosDados, usuarioId, this.regras(novosDados));
    if (!ausencia) throw this.naoEncontrada();
    return this.comDias(ausencia);
  }

  async excluir(id: unknown, usuarioId: number): Promise<void> {
    const excluiu = await this.ausenciaRepository.excluir(this.validar(IdSchema, id), usuarioId);
    if (!excluiu) throw this.naoEncontrada();
  }

  // O repository chama esta função dentro da transação, com o colaborador travado
  private regras(dados: AusenciaInput): ValidarAusencia {
    return ({ admissao, sobrepoe, temFalta }) => {
      if (!admissao) throw new AppError(400, "COLABORADOR_INVALIDO", "Colaborador não encontrado.");
      // No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
      if (dados.inicio < admissao) {
        throw new AppError(400, "ANTES_DA_ADMISSAO", "A ausência não pode começar antes da admissão.");
      }
      if (sobrepoe) {
        throw new AppError(409, "AUSENCIA_SOBREPOSTA", "Já há férias ou afastamento registrado nessas datas.");
      }
      if (temFalta) throw new AppError(409, "FALTA_NO_PERIODO", "Há falta registrada dentro desse período.");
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

  // Dias contados e, para o GESTOR, sem o motivo, que pode ser de saúde
  private paraConsulta(ausencia: Ausencia, perfil: Perfil): AusenciaConsulta {
    const completa = this.comDias(ausencia);
    if (perfil !== "GESTOR") return completa;
    const { motivo: _, ...semMotivo } = completa;
    return semMotivo;
  }

  private comDias(ausencia: Ausencia): AusenciaComDias {
    return { ...ausencia, dias: diasEntre(ausencia.inicio, ausencia.fim) };
  }

  private naoEncontrada(): AppError {
    return new AppError(404, "AUSENCIA_NAO_ENCONTRADA", "Ausência não encontrada.");
  }
}
