import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import type { AusenciaInput, TIPOS_AUSENCIA } from "../dto/ausencia.dto.js";

export type TipoAusencia = (typeof TIPOS_AUSENCIA)[number];

// Ausência como sai do banco, com o nome do colaborador para a lista
export interface Ausencia {
  id: number;
  colaboradorId: number;
  colaboradorNome: string;
  tipo: TipoAusencia;
  inicio: string; // AAAA-MM-DD
  fim: string; // último dia fora do trabalho
  motivo: string | null;
}

// Como a API devolve: com os dias contados. O GESTOR recebe sem o motivo
export type AusenciaComDias = Ausencia & { dias: number };
export type AusenciaConsulta = Omit<AusenciaComDias, "motivo"> & { motivo?: string | null };

// O que o repository descobre na transação para o service decidir.
// admissao null: o colaborador não existe
export type ConferenciaAusencia = { admissao: string | null; sobrepoe: boolean; temFalta: boolean };
// Se lançar erro, nada é gravado
export type ValidarAusencia = (conferencia: ConferenciaAusencia) => void;

export type FiltroAusencia = { colaboradorId?: number | undefined; tipo?: TipoAusencia | undefined };

// Acesso ao banco. O usuarioId vai nas alterações para a auditoria
export interface IAusenciaRepository {
  listar(filtro: FiltroAusencia): Promise<Ausencia[]>;
  buscarPorId(id: number): Promise<Ausencia | null>;
  criar(dados: AusenciaInput, usuarioId: number, validar: ValidarAusencia): Promise<Ausencia>;
  editar(id: number, dados: AusenciaInput, usuarioId: number, validar: ValidarAusencia): Promise<Ausencia | null>; // null = não existe
  excluir(id: number, usuarioId: number): Promise<boolean>; // false = não existe
}

// id, dados e filtro são "unknown": vêm da requisição sem validar.
// O perfil decide se o motivo aparece
export interface IAusenciaService {
  listar(filtro: unknown, perfil: Perfil): Promise<AusenciaConsulta[]>;
  buscarPorId(id: unknown, perfil: Perfil): Promise<AusenciaConsulta>;
  criar(dados: unknown, usuarioId: number): Promise<AusenciaComDias>;
  editar(id: unknown, dados: unknown, usuarioId: number): Promise<AusenciaComDias>;
  excluir(id: unknown, usuarioId: number): Promise<void>;
}
