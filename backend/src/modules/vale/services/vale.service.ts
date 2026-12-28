import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { paraCentavos } from "../../../shared/regras/vales.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { EdicaoValeSchema, FiltroValeSchema, NovoValeSchema, type EdicaoVale } from "../dto/vale.dto.js";
import type { IValeRepository, IValeService, Vale, ValidarExclusao, ValidarVale } from "../interfaces/vale.interfaces.js";

const VALE_FECHADO = "23503"; // violação de chave estrangeira: há item de um mês fechado

// Regras de quem recebe qual vale: valida a entrada e decide o que o banco encontrou
export class ValeService implements IValeService {
  // Depende só da interface, não do SQL
  constructor(private readonly valeRepository: IValeRepository) {}

  async listar(filtro: unknown): Promise<Vale[]> {
    return this.valeRepository.listar(this.validar(FiltroValeSchema, filtro).colaboradorId);
  }

  async criar(dados: unknown, usuarioId: number): Promise<Vale> {
    const vale = this.validar(NovoValeSchema, dados);
    return this.valeRepository.criar(vale, usuarioId, this.regras(vale));
  }

  async editar(id: unknown, dados: unknown, usuarioId: number): Promise<Vale> {
    const valeId = this.validar(IdSchema, id);
    const novos = this.validar(EdicaoValeSchema, dados);

    const vale = await this.valeRepository.editar(valeId, novos, usuarioId, this.regras(novos));
    if (!vale) throw this.naoEncontrado();
    return vale;
  }

  async excluir(id: unknown, usuarioId: number): Promise<void> {
    const valeId = this.validar(IdSchema, id);
    let excluiu: boolean;
    try {
      excluiu = await this.valeRepository.excluir(valeId, usuarioId, this.regraDoProprio);
    } catch (erro) {
      if ((erro as { code?: unknown } | null)?.code === VALE_FECHADO) {
        throw new AppError(409, "VALE_FECHADO", "Este vale já entrou num mês fechado. Em vez de excluir, informe a data de fim.");
      }
      throw erro;
    }
    if (!excluiu) throw this.naoEncontrado();
  }

  // Vale para todos os perfis, também na criação e na edição
  private readonly regraDoProprio: ValidarExclusao = ({ proprio }) => {
    if (proprio) throw new AppError(409, "PROPRIO_VALE", "Você não pode alterar os seus próprios vales: peça a outra pessoa autorizada.");
  };

  // O repository chama esta função dentro da transação, com o colaborador travado
  private regras(dados: EdicaoVale): ValidarVale {
    return ({ admissao, proprio, tipoAtivo, sobrepoe, anterior }) => {
      if (!admissao) throw new AppError(400, "COLABORADOR_INVALIDO", "Colaborador não encontrado.");
      this.regraDoProprio({ proprio });
      if (tipoAtivo === null) throw new AppError(400, "TIPO_INVALIDO", "Tipo de vale não encontrado.");
      // Quem já recebe um tipo desativado ainda pode ter o vale corrigido ou encerrado
      if (!tipoAtivo && !anterior) throw new AppError(409, "TIPO_INATIVO", "Este tipo de vale está desativado.");
      // O mês fechado guarda cópias, mas mudar o valor aqui esconderia quanto a pessoa recebia
      if (anterior?.fechado && (paraCentavos(anterior.valor) !== paraCentavos(dados.valor) || anterior.inicio !== dados.inicio)) {
        throw new AppError(409, "VALE_FECHADO", "Este vale já entrou num mês fechado: só a data de fim pode mudar. Para outro valor, encerre este e crie um novo.");
      }
      if (dados.inicio < admissao) {
        throw new AppError(400, "ANTES_DA_ADMISSAO", "O vale não pode começar antes da admissão.");
      }
      if (sobrepoe) throw new AppError(409, "VALE_SOBREPOSTO", "O colaborador já tem este vale nessas datas.");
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
    return new AppError(404, "VALE_NAO_ENCONTRADO", "Vale não encontrado.");
  }
}
