import type { FeriadoInput } from "../dto/feriado.dto.js";

// Feriado como sai do banco
export interface Feriado {
  id: number;
  data: string; // AAAA-MM-DD
  nome: string;
}

// Acesso ao banco. O usuarioId vai nas alterações para a auditoria (RF05)
export interface IFeriadoRepository {
  listar(ano?: number): Promise<Feriado[]>;
  buscarPorId(id: number): Promise<Feriado | null>;
  criar(dados: FeriadoInput, usuarioId: number): Promise<Feriado>;
  editar(id: number, dados: FeriadoInput, usuarioId: number): Promise<Feriado | null>; // null = não existe
  excluir(id: number, usuarioId: number): Promise<boolean>; // false = não existe
}

// id, dados e filtro são "unknown": vêm da requisição sem validar
export interface IFeriadoService {
  listar(filtro: unknown): Promise<Feriado[]>;
  buscarPorId(id: unknown): Promise<Feriado>;
  criar(dados: unknown, usuarioId: number): Promise<Feriado>;
  editar(id: unknown, dados: unknown, usuarioId: number): Promise<Feriado>;
  excluir(id: unknown, usuarioId: number): Promise<void>;
}
