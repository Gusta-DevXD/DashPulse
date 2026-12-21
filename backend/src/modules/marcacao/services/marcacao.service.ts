import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { EdicaoMarcacaoSchema, FiltroMarcacaoSchema, MarcacaoSchema } from "../dto/marcacao.dto.js";
import type { IMarcacaoRepository, IMarcacaoService, Marcacao, ValidarMarcacao } from "../interfaces/marcacao.interfaces.js";

// Regras das marcações: valida a entrada e decide o que o banco
// encontrou na transação
export class MarcacaoService implements IMarcacaoService {
  // Depende só da interface, não do SQL
  constructor(private readonly marcacaoRepository: IMarcacaoRepository) {}

  async listar(filtro: unknown): Promise<Marcacao[]> {
    return this.marcacaoRepository.listar(this.validar(FiltroMarcacaoSchema, filtro));
  }

  async buscarPorId(id: unknown): Promise<Marcacao> {
    const marcacao = await this.marcacaoRepository.buscarPorId(this.validar(IdSchema, id));
    if (!marcacao) throw this.naoEncontrada();
    return marcacao;
  }

  async criar(dados: unknown, usuarioId: number): Promise<Marcacao> {
    const marcacao = this.validar(MarcacaoSchema, dados);
    return this.marcacaoRepository.criar(marcacao, usuarioId, this.regras(marcacao.data));
  }

  async editar(id: unknown, dados: unknown, usuarioId: number): Promise<Marcacao> {
    const marcacaoId = this.validar(IdSchema, id);
    const novosDados = this.validar(EdicaoMarcacaoSchema, dados);

    const marcacao = await this.marcacaoRepository.editar(marcacaoId, novosDados, usuarioId, this.regras(novosDados.data));
    if (!marcacao) throw this.naoEncontrada();
    return marcacao;
  }

  async excluir(id: unknown, usuarioId: number): Promise<void> {
    const excluiu = await this.marcacaoRepository.excluir(this.validar(IdSchema, id), usuarioId);
    if (!excluiu) throw this.naoEncontrada();
  }

  // O repository chama esta função dentro da transação, com o colaborador travado
  private regras(data: string): ValidarMarcacao {
    return ({ admissao, duplicada }) => {
      if (!admissao) throw new AppError(400, "COLABORADOR_INVALIDO", "Colaborador não encontrado.");
      // No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
      if (data < admissao) {
        throw new AppError(400, "ANTES_DA_ADMISSAO", "A marcação não pode ser antes da admissão.");
      }
      if (duplicada) throw new AppError(409, "MARCACAO_REPETIDA", "Já há uma marcação nesse dia e hora.");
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

  private naoEncontrada(): AppError {
    return new AppError(404, "MARCACAO_NAO_ENCONTRADA", "Marcação não encontrada.");
  }
}
