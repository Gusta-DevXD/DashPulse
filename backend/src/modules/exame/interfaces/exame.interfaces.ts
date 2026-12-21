import type { StatusExame } from "../../../shared/regras/exame.js";
import type { ExameInput, TIPOS_EXAME } from "../dto/exame.dto.js";

export type TipoExame = (typeof TIPOS_EXAME)[number];

// Exame como sai do banco, com o nome do colaborador para a lista
export interface Exame {
  id: number;
  colaboradorId: number;
  colaboradorNome: string;
  tipo: TipoExame;
  dataRealizacao: string | null; // AAAA-MM-DD
  dataVencimento: string | null;
  observacao: string | null;
}

// Como a API devolve: com o status calculado
export type ExameComStatus = Exame & { status: StatusExame };

// Acesso ao banco. O usuarioId vai nas alterações para a auditoria
export interface IExameRepository {
  listar(colaboradorId?: number): Promise<Exame[]>;
  buscarPorId(id: number): Promise<Exame | null>;
  criar(dados: ExameInput, usuarioId: number): Promise<Exame>;
  editar(id: number, dados: ExameInput, usuarioId: number): Promise<Exame | null>; // null = não existe
  excluir(id: number, usuarioId: number): Promise<boolean>; // false = não existe
}

// id, dados e filtro são "unknown": vêm da requisição sem validar
export interface IExameService {
  listar(filtro: unknown): Promise<ExameComStatus[]>;
  buscarPorId(id: unknown): Promise<ExameComStatus>;
  criar(dados: unknown, usuarioId: number): Promise<ExameComStatus>;
  editar(id: unknown, dados: unknown, usuarioId: number): Promise<ExameComStatus>;
  excluir(id: unknown, usuarioId: number): Promise<void>;
}
