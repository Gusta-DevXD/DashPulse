import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { calcularBanco } from "../../../shared/regras/banco.js";
import { hojeNoBrasil, somarDias } from "../../../shared/regras/datas.js";
import type { Espelho } from "../../horas/interfaces/horas.interfaces.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { AjusteSchema, FiltroBancoSchema, InicioSchema, type AjusteInput } from "../dto/banco.dto.js";
import type { Ajuste, Banco, IBancoRepository, IBancoService, ValidarAjuste } from "../interfaces/banco.interfaces.js";

// De onde vêm os dias: o espelho do módulo de horas
type EspelhoDe = (colaboradorId: number, de: string, ate: string) => Promise<Espelho>;

// Saldo do banco de horas: dias do espelho desde o início do controle + ajustes manuais
export class BancoService implements IBancoService {
  constructor(
    private readonly bancoRepository: IBancoRepository,
    private readonly espelhoDe: EspelhoDe,
  ) {}

  async banco(filtro: unknown): Promise<Banco> {
    return this.montar(this.validar(FiltroBancoSchema, filtro).colaboradorId);
  }

  // Do próprio usuário (RF42): o colaborador vem do login, nunca da URL
  async meuBanco(usuarioId: number): Promise<Banco> {
    const colaboradorId = await this.bancoRepository.colaboradorDoUsuario(usuarioId);
    if (!colaboradorId) throw new AppError(404, "SEM_COLABORADOR", "Seu usuário não está ligado a um colaborador.");
    return this.montar(colaboradorId);
  }

  async definirInicio(colaboradorId: unknown, dados: unknown, usuarioId: number): Promise<void> {
    const id = this.validar(IdSchema, colaboradorId);
    const { data } = this.validar(InicioSchema, dados);
    if (!(await this.bancoRepository.definirInicio(id, data, usuarioId))) throw this.colaboradorNaoEncontrado();
  }

  async listarAjustes(filtro: unknown): Promise<Ajuste[]> {
    return this.bancoRepository.listarAjustes(this.validar(FiltroBancoSchema, filtro).colaboradorId);
  }

  async criarAjuste(dados: unknown, usuarioId: number): Promise<Ajuste> {
    const ajuste = this.validar(AjusteSchema, dados);
    return this.bancoRepository.criarAjuste(ajuste, usuarioId, this.regras(ajuste));
  }

  async excluirAjuste(id: unknown, usuarioId: number): Promise<void> {
    const excluiu = await this.bancoRepository.excluirAjuste(this.validar(IdSchema, id), usuarioId);
    if (!excluiu) throw new AppError(404, "AJUSTE_NAO_ENCONTRADO", "Lançamento não encontrado.");
  }

  private async montar(colaboradorId: number): Promise<Banco> {
    const dados = await this.bancoRepository.dadosDoBanco(colaboradorId);
    if (!dados) throw this.colaboradorNaoEncontrado();
    if (!dados.desde) {
      throw new AppError(409, "SEM_INICIO_CONTROLE", "Defina a data de início do banco de horas deste colaborador.");
    }

    const hoje = hojeNoBrasil();
    const ate = somarDias(hoje, -1); // hoje ainda não terminou
    // Se o controle começa hoje, não há dia fechado: só os ajustes contam
    const dias = dados.desde <= ate ? (await this.espelhoDe(colaboradorId, dados.desde, ate)).dias : [];
    const saldo = calcularBanco(dias, dados.ajustes, dados.desde, hoje);
    return { colaborador: { id: colaboradorId, nome: dados.nome }, desde: dados.desde, ate, ...saldo };
  }

  // O repository chama dentro da transação, com o colaborador travado
  private regras(dados: AjusteInput): ValidarAjuste {
    return ({ existe, desde, saldoInicialExiste }) => {
      if (!existe) throw new AppError(400, "COLABORADOR_INVALIDO", "Colaborador não encontrado.");
      if (!desde) throw new AppError(409, "SEM_INICIO_CONTROLE", "Defina antes a data de início do banco de horas.");
      if (dados.data < desde) {
        throw new AppError(400, "ANTES_DO_INICIO", "O lançamento não pode ser anterior ao início do banco de horas.");
      }
      if (dados.tipo === "SALDO_INICIAL" && saldoInicialExiste) {
        throw new AppError(409, "SALDO_INICIAL_REPETIDO", "Este colaborador já tem saldo inicial. Exclua o anterior para lançar outro.");
      }
    };
  }

  private validar<T extends z.ZodType>(schema: T, valor: unknown): z.infer<T> {
    const resultado = schema.safeParse(valor);
    if (!resultado.success) throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    return resultado.data;
  }

  private colaboradorNaoEncontrado(): AppError {
    return new AppError(404, "COLABORADOR_NAO_ENCONTRADO", "Colaborador não encontrado.");
  }
}
