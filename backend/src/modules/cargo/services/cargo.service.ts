import { AppError } from "../../../shared/errors/app-error.js";
import { VE_DADOS_RESTRITOS } from "../../../shared/regras/acesso.js";
import { CARGA_MAXIMA_ESTAGIO } from "../../../shared/regras/estagio.js";
import { montarHistorico, type EntradaHistorico } from "../../../shared/regras/historico-cargo.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { CargoSchema, type CargoInput } from "../dto/cargo.dto.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import type { Cargo, CargoConsulta, ICargoRepository, ICargoService, ValidarEstagiarios } from "../interfaces/cargo.interfaces.js";

// Códigos de erro do Postgres que viram 409
const NOME_REPETIDO = "23505"; // violação de UNIQUE
const CARGO_EM_USO = "23503"; // violação de chave estrangeira

// Regras de negócio dos cargos: valida a entrada e traduz os erros do banco
export class CargoService implements ICargoService {
  // Depende só da interface, não do SQL
  constructor(private readonly cargoRepository: ICargoRepository) {}

  async listar(perfil: Perfil): Promise<CargoConsulta[]> {
    const cargos = await this.cargoRepository.listar();
    return cargos.map((cargo) => this.ocultarSalario(cargo, perfil));
  }

  async buscarPorId(id: unknown, perfil: Perfil): Promise<CargoConsulta> {
    const cargo = await this.cargoRepository.buscarPorId(this.validarId(id));
    if (!cargo) throw this.naoEncontrado();
    return this.ocultarSalario(cargo, perfil);
  }

  // Lê o cargo antes da auditoria: uma edição feita no meio só fica de fora até a próxima leitura
  async historico(id: unknown): Promise<EntradaHistorico[]> {
    const cargoId = this.validarId(id);
    const cargo = await this.cargoRepository.buscarPorId(cargoId);
    if (!cargo) throw this.naoEncontrado();
    return montarHistorico(cargo, await this.cargoRepository.historico(cargoId));
  }

  async criar(dados: unknown, usuarioId: number): Promise<Cargo> {
    const cargo = this.validarDados(dados);
    try {
      return await this.cargoRepository.criar(cargo, usuarioId);
    } catch (erro) {
      throw this.traduzirNomeRepetido(erro);
    }
  }

  async editar(id: unknown, dados: unknown, usuarioId: number): Promise<Cargo> {
    const cargoId = this.validarId(id);
    const novosDados = this.validarDados(dados);

    let cargo: Cargo | null;
    try {
      cargo = await this.cargoRepository.editar(cargoId, novosDados, usuarioId, this.regraDeEstagio(novosDados));
    } catch (erro) {
      throw this.traduzirNomeRepetido(erro);
    }

    if (!cargo) throw this.naoEncontrado();
    return cargo;
  }

  async excluir(id: unknown, usuarioId: number): Promise<void> {
    const cargoId = this.validarId(id);

    let excluiu: boolean;
    try {
      excluiu = await this.cargoRepository.excluir(cargoId, usuarioId);
    } catch (erro) {
      // O banco recusa o DELETE se algum colaborador usar o cargo
      if (this.codigoDoBanco(erro) === CARGO_EM_USO) {
        throw new AppError(409, "CARGO_EM_USO", "Há colaboradores neste cargo.");
      }
      throw erro;
    }

    if (!excluiu) throw this.naoEncontrado();
  }

  // Converte o texto da URL em número, ou responde 400
  private validarId(id: unknown): number {
    const resultado = IdSchema.safeParse(id);
    if (!resultado.success) {
      throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    }
    return resultado.data;
  }

  // Devolve ao cliente a mensagem do primeiro campo inválido
  private validarDados(dados: unknown): CargoInput {
    const resultado = CargoSchema.safeParse(dados);
    if (!resultado.success) {
      throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    }
    return resultado.data;
  }

  // O repository chama esta função dentro da transação
  private regraDeEstagio(dados: CargoInput): ValidarEstagiarios {
    return (temEstagiarioAtivo) => {
      if (temEstagiarioAtivo && dados.cargaHorariaSemanal > CARGA_MAXIMA_ESTAGIO) {
        throw new AppError(409, "CARGA_DE_ESTAGIO", "Há estagiários neste cargo: a carga horária não pode passar de 30 horas.");
      }
    };
  }

  // Num cargo com uma pessoa só, o salário de referência revela o salário dela
  private ocultarSalario(cargo: Cargo, perfil: Perfil): CargoConsulta {
    if (VE_DADOS_RESTRITOS.includes(perfil)) return cargo;
    const { salarioReferencia: _, ...publico } = cargo;
    return publico;
  }

  private naoEncontrado(): AppError {
    return new AppError(404, "CARGO_NAO_ENCONTRADO", "Cargo não encontrado.");
  }

  // Outros erros seguem como estão e viram 500 no errorHandler
  private traduzirNomeRepetido(erro: unknown): unknown {
    if (this.codigoDoBanco(erro) !== NOME_REPETIDO) return erro;
    return new AppError(409, "NOME_REPETIDO", "Já existe um cargo com esse nome.");
  }

  // O pg coloca o código do Postgres na propriedade "code" do erro
  private codigoDoBanco(erro: unknown): unknown {
    return (erro as { code?: unknown } | null)?.code;
  }
}
