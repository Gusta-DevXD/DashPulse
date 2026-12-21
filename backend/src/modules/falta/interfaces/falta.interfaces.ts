import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import type { FaltaInput } from "../dto/falta.dto.js";

// Falta como sai do banco, com o nome do colaborador para a lista
export interface Falta {
  id: number;
  colaboradorId: number;
  colaboradorNome: string;
  data: string; // AAAA-MM-DD
  justificada: boolean;
  motivo: string | null;
}

// O GESTOR recebe sem o motivo
export type FaltaConsulta = Omit<Falta, "motivo"> & { motivo?: string | null };

// O que o repository descobre na transação para o service decidir.
// admissao null: o colaborador não existe
export type ConferenciaFalta = { admissao: string | null; duplicada: boolean; emAusencia: boolean };
// Se lançar erro, nada é gravado
export type ValidarFalta = (conferencia: ConferenciaFalta) => void;

export type FiltroFalta = { colaboradorId?: number | undefined; justificada?: boolean | undefined };

// Acesso ao banco. O usuarioId vai nas alterações para a auditoria
export interface IFaltaRepository {
  listar(filtro: FiltroFalta): Promise<Falta[]>;
  buscarPorId(id: number): Promise<Falta | null>;
  criar(dados: FaltaInput, usuarioId: number, validar: ValidarFalta): Promise<Falta>;
  editar(id: number, dados: FaltaInput, usuarioId: number, validar: ValidarFalta): Promise<Falta | null>; // null = não existe
  excluir(id: number, usuarioId: number): Promise<boolean>; // false = não existe
}

// id, dados e filtro são "unknown": vêm da requisição sem validar.
// O perfil decide se o motivo aparece
export interface IFaltaService {
  listar(filtro: unknown, perfil: Perfil): Promise<FaltaConsulta[]>;
  buscarPorId(id: unknown, perfil: Perfil): Promise<FaltaConsulta>;
  criar(dados: unknown, usuarioId: number): Promise<Falta>;
  editar(id: unknown, dados: unknown, usuarioId: number): Promise<Falta>;
  excluir(id: unknown, usuarioId: number): Promise<void>;
}
