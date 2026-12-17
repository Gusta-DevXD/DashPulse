import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { VE_DADOS_RESTRITOS } from "../../../shared/regras/acesso.js";
import { CARGA_MAXIMA_ESTAGIO } from "../../../shared/regras/estagio.js";
import { IdSchema } from "../../../shared/validation/id.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import { ColaboradorSchema, FiltroSchema, StatusSchema } from "../dto/colaborador.dto.js";
import type {
  Colaborador,
  ColaboradorConsulta,
  IColaboradorRepository,
  IColaboradorService,
  Pagina,
  ValidarCargo,
} from "../interfaces/colaborador.interfaces.js";

const CPF_REPETIDO = "23505"; // código do Postgres para violação de UNIQUE

// Regras de negócio dos colaboradores
export class ColaboradorService implements IColaboradorService {
  // Depende só da interface, não do SQL
  constructor(private readonly colaboradorRepository: IColaboradorRepository) {}

  async listar(filtro: unknown, perfil: Perfil): Promise<Pagina<ColaboradorConsulta>> {
    const valido = this.validar(FiltroSchema, filtro);
    const { itens, total } = await this.colaboradorRepository.listar(valido);
    return {
      itens: itens.map((c) => this.ocultarDadosRestritos(c, perfil)),
      pagina: valido.pagina,
      porPagina: valido.porPagina,
      total,
    };
  }

  async buscarPorId(id: unknown, perfil: Perfil): Promise<ColaboradorConsulta> {
    const colaborador = await this.colaboradorRepository.buscarPorId(this.validar(IdSchema, id));
    if (!colaborador) throw this.naoEncontrado();
    return this.ocultarDadosRestritos(colaborador, perfil);
  }

  async criar(dados: unknown, usuarioId: number): Promise<Colaborador> {
    const novo = this.validar(ColaboradorSchema, dados);
    try {
      return await this.colaboradorRepository.criar(novo, usuarioId, this.regraDoCargo);
    } catch (erro) {
      throw this.traduzirCpfRepetido(erro);
    }
  }

  async editar(id: unknown, dados: unknown, usuarioId: number): Promise<Colaborador> {
    const colaboradorId = this.validar(IdSchema, id);
    const novos = this.validar(ColaboradorSchema, dados);

    let colaborador: Colaborador | null;
    try {
      colaborador = await this.colaboradorRepository.editar(colaboradorId, novos, usuarioId, this.regraDoCargo);
    } catch (erro) {
      throw this.traduzirCpfRepetido(erro);
    }

    if (!colaborador) throw this.naoEncontrado();
    return colaborador;
  }

  async alterarStatus(id: unknown, dados: unknown, usuarioId: number): Promise<Colaborador> {
    const colaboradorId = this.validar(IdSchema, id);
    const { ativo } = this.validar(StatusSchema, dados);

    const colaborador = await this.colaboradorRepository.alterarStatus(colaboradorId, ativo, usuarioId, this.regraDoCargo);
    if (!colaborador) throw this.naoEncontrado();
    return colaborador;
  }

  // Devolve os dados validados, ou responde 400 com a primeira mensagem
  private validar<T>(schema: z.ZodType<T>, dados: unknown): T {
    const resultado = schema.safeParse(dados);
    if (!resultado.success) {
      throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    }
    return resultado.data;
  }

  // O repository chama esta função dentro da transação, com o cargo travado.
  // A regra das 30 horas vale só para estagiário ativo
  private readonly regraDoCargo: ValidarCargo = (cargaHoraria, { tipoContrato, ativo }) => {
    if (cargaHoraria === null) {
      throw new AppError(400, "CARGO_INVALIDO", "Cargo não encontrado.");
    }
    if (ativo && tipoContrato === "ESTAGIO" && cargaHoraria > CARGA_MAXIMA_ESTAGIO) {
      throw new AppError(409, "CARGA_DE_ESTAGIO", "Estagiário não pode ocupar cargo com mais de 30 horas semanais.");
    }
  };

  // Tira da resposta CPF, contatos e salário de quem não pode ver
  private ocultarDadosRestritos(colaborador: Colaborador, perfil: Perfil): ColaboradorConsulta {
    if (VE_DADOS_RESTRITOS.includes(perfil)) return colaborador;
    const { salario: _s, cpf: _c, email: _e, telefone: _t, ...publico } = colaborador;
    return publico;
  }

  private naoEncontrado(): AppError {
    return new AppError(404, "COLABORADOR_NAO_ENCONTRADO", "Colaborador não encontrado.");
  }

  // Outros erros seguem como estão: os AppError chegam ao cliente e o resto vira 500
  private traduzirCpfRepetido(erro: unknown): unknown {
    if ((erro as { code?: unknown } | null)?.code !== CPF_REPETIDO) return erro;
    return new AppError(409, "CPF_REPETIDO", "Já existe um colaborador com esse CPF.");
  }
}
