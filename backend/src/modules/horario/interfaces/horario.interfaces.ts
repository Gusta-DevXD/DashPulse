import type { HorarioInput } from "../dto/horario.dto.js";

// Horário como sai do banco. emUso conta os colaboradores ligados a ele
export interface Horario extends HorarioInput {
  id: number;
  emUso: number;
}

// Acesso ao banco. O usuarioId vai nas alterações para a auditoria (RF05)
export interface IHorarioRepository {
  listar(): Promise<Horario[]>;
  buscarPorId(id: number): Promise<Horario | null>;
  criar(dados: HorarioInput, usuarioId: number): Promise<Horario>;
  editar(id: number, dados: HorarioInput, usuarioId: number): Promise<Horario | null>; // null = não existe
  excluir(id: number, usuarioId: number): Promise<boolean>; // false = não existe
  // false = o colaborador não existe. Horário inexistente sobe como erro de chave estrangeira
  vincular(colaboradorId: number, horarioId: number | null, usuarioId: number): Promise<boolean>;
}

// id e dados são "unknown": vêm da requisição sem validar
export interface IHorarioService {
  listar(): Promise<Horario[]>;
  buscarPorId(id: unknown): Promise<Horario>;
  criar(dados: unknown, usuarioId: number): Promise<Horario>;
  editar(id: unknown, dados: unknown, usuarioId: number): Promise<Horario>;
  excluir(id: unknown, usuarioId: number): Promise<void>;
  vincular(colaboradorId: unknown, dados: unknown, usuarioId: number): Promise<void>;
}
