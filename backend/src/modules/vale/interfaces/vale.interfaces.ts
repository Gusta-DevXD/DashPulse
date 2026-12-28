import type { BaseVale } from "../../../shared/regras/vales.js";
import type { EdicaoVale, NovoVale } from "../dto/vale.dto.js";

// Um vale de um colaborador, com o tipo dele
export interface Vale {
  id: number;
  colaboradorId: number;
  tipoId: number;
  tipoNome: string;
  base: BaseVale;
  valor: string; // texto ("11.00") para não perder precisão
  inicio: string; // AAAA-MM-DD
  fim: string | null; // último dia
  fechado: boolean; // já entrou num mês fechado: só o fim pode mudar
}

// O que o repository descobre na transação para o service decidir.
// Se a função lançar erro, nada é gravado
export interface ConferenciaVale {
  admissao: string | null; // null: o colaborador não existe
  proprio: boolean; // o vale é de quem está gravando
  tipoAtivo: boolean | null; // null: o tipo não existe
  sobrepoe: boolean; // já tem o mesmo tipo nessas datas
  anterior: Vale | null; // null na criação
}
export type ValidarVale = (conferencia: ConferenciaVale) => void;
export type ValidarExclusao = (conferencia: Pick<ConferenciaVale, "proprio">) => void;

// Acesso ao banco. O usuarioId vai nas alterações para a auditoria
export interface IValeRepository {
  listar(colaboradorId: number): Promise<Vale[]>;
  criar(dados: NovoVale, usuarioId: number, validar: ValidarVale): Promise<Vale>;
  editar(id: number, dados: EdicaoVale, usuarioId: number, validar: ValidarVale): Promise<Vale | null>; // null = não existe
  excluir(id: number, usuarioId: number, validar: ValidarExclusao): Promise<boolean>; // false = não existe
}

// filtro, id e dados são "unknown": vêm da requisição sem validar
export interface IValeService {
  listar(filtro: unknown): Promise<Vale[]>;
  criar(dados: unknown, usuarioId: number): Promise<Vale>;
  editar(id: unknown, dados: unknown, usuarioId: number): Promise<Vale>;
  excluir(id: unknown, usuarioId: number): Promise<void>;
}
