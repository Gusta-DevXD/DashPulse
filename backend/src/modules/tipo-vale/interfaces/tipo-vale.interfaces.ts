import type { BaseVale } from "../../../shared/regras/vales.js";
import type { TipoValeInput } from "../dto/tipo-vale.dto.js";

export interface TipoVale {
  id: number;
  nome: string;
  base: BaseVale;
  valorPadrao: string; // texto ("11.00") para não perder precisão
  descontaFaltas: boolean;
  ativo: boolean;
}

// O que o repository descobre na transação. Se a função lançar erro, a edição é desfeita
export type ValidarTipoVale = (conferencia: { baseAtual: BaseVale; emUso: boolean }) => void;

// Acesso ao banco. O usuarioId vai nas alterações para a auditoria
export interface ITipoValeRepository {
  listar(): Promise<TipoVale[]>;
  buscarPorId(id: number): Promise<TipoVale | null>;
  criar(dados: TipoValeInput, usuarioId: number): Promise<TipoVale>;
  editar(id: number, dados: TipoValeInput, usuarioId: number, validar: ValidarTipoVale): Promise<TipoVale | null>; // null = não existe
  excluir(id: number, usuarioId: number): Promise<boolean>; // false = não existe
}

// id e dados são "unknown": vêm da requisição sem validar
export interface ITipoValeService {
  listar(): Promise<TipoVale[]>;
  buscarPorId(id: unknown): Promise<TipoVale>;
  criar(dados: unknown, usuarioId: number): Promise<TipoVale>;
  editar(id: unknown, dados: unknown, usuarioId: number): Promise<TipoVale>;
  excluir(id: unknown, usuarioId: number): Promise<void>;
}
