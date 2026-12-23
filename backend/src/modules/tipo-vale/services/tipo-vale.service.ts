import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { TipoValeSchema } from "../dto/tipo-vale.dto.js";
import type { ITipoValeRepository, ITipoValeService, TipoVale } from "../interfaces/tipo-vale.interfaces.js";

// Códigos de erro do Postgres que viram 409
const NOME_REPETIDO = "23505"; // violação de UNIQUE
const TIPO_EM_USO = "23503"; // violação de chave estrangeira

// Regras dos tipos de vale: valida a entrada e traduz os erros do banco
export class TipoValeService implements ITipoValeService {
  // Depende só da interface, não do SQL
  constructor(private readonly tipoValeRepository: ITipoValeRepository) {}

  listar(): Promise<TipoVale[]> {
    return this.tipoValeRepository.listar();
  }

  async buscarPorId(id: unknown): Promise<TipoVale> {
    const tipo = await this.tipoValeRepository.buscarPorId(this.validar(IdSchema, id));
    if (!tipo) throw this.naoEncontrado();
    return tipo;
  }

  async criar(dados: unknown, usuarioId: number): Promise<TipoVale> {
    const tipo = this.validar(TipoValeSchema, dados);
    return this.traduzindoErros(() => this.tipoValeRepository.criar(tipo, usuarioId));
  }

  async editar(id: unknown, dados: unknown, usuarioId: number): Promise<TipoVale> {
    const tipoId = this.validar(IdSchema, id);
    const novos = this.validar(TipoValeSchema, dados);

    const tipo = await this.traduzindoErros(() =>
      this.tipoValeRepository.editar(tipoId, novos, usuarioId, ({ baseAtual, emUso }) => {
        // R$ 11 por dia viraria R$ 11 por mês para quem já recebe
        if (emUso && novos.base !== baseAtual) {
          throw new AppError(409, "BASE_EM_USO", "Há colaboradores com este vale: não dá para trocar entre valor por dia e por mês.");
        }
      }),
    );
    if (!tipo) throw this.naoEncontrado();
    return tipo;
  }

  async excluir(id: unknown, usuarioId: number): Promise<void> {
    const tipoId = this.validar(IdSchema, id);
    const excluiu = await this.traduzindoErros(() => this.tipoValeRepository.excluir(tipoId, usuarioId));
    if (!excluiu) throw this.naoEncontrado();
  }

  // Outros erros seguem como estão e viram 500 no errorHandler
  private async traduzindoErros<T>(operacao: () => Promise<T>): Promise<T> {
    try {
      return await operacao();
    } catch (erro) {
      const codigo = (erro as { code?: unknown } | null)?.code; // o pg guarda aqui o código do Postgres
      if (codigo === NOME_REPETIDO) throw new AppError(409, "NOME_REPETIDO", "Já existe um tipo de vale com esse nome.");
      if (codigo === TIPO_EM_USO) {
        throw new AppError(409, "TIPO_EM_USO", "Há colaboradores com este vale. Em vez de excluir, desative o tipo.");
      }
      throw erro;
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
    return new AppError(404, "TIPO_NAO_ENCONTRADO", "Tipo de vale não encontrado.");
  }
}
