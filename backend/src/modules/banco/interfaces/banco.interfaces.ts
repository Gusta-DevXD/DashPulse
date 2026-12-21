import type { AjusteInput } from "../dto/banco.dto.js";

export interface Ajuste {
  id: number;
  colaboradorId: number;
  data: string; // AAAA-MM-DD
  minutos: number;
  tipo: "SALDO_INICIAL" | "AJUSTE";
  motivo: string;
}

// O que o repository lê. null: o colaborador não existe
export interface DadosBanco {
  nome: string;
  desde: string | null; // início do controle
  ajustes: Ajuste[];
}

// O que o repository descobre na transação para o service decidir
export type ConferenciaAjuste = { existe: boolean; desde: string | null; saldoInicialExiste: boolean };
export type ValidarAjuste = (conferencia: ConferenciaAjuste) => void;

export interface Banco {
  colaborador: { id: number; nome: string };
  desde: string;
  ate: string; // último dia contado (ontem)
  saldoDias: number;
  saldoAjustes: number;
  saldo: number; // minutos
}

export interface IBancoRepository {
  dadosDoBanco(colaboradorId: number): Promise<DadosBanco | null>;
  colaboradorDoUsuario(usuarioId: number): Promise<number | null>;
  definirInicio(colaboradorId: number, data: string, usuarioId: number): Promise<boolean>; // false = não existe
  listarAjustes(colaboradorId: number): Promise<Ajuste[]>;
  criarAjuste(dados: AjusteInput, usuarioId: number, validar: ValidarAjuste): Promise<Ajuste>;
  excluirAjuste(id: number, usuarioId: number): Promise<boolean>; // false = não existe
}

export interface IBancoService {
  banco(filtro: unknown): Promise<Banco>;
  meuBanco(usuarioId: number): Promise<Banco>;
  definirInicio(colaboradorId: unknown, dados: unknown, usuarioId: number): Promise<void>;
  listarAjustes(filtro: unknown): Promise<Ajuste[]>;
  criarAjuste(dados: unknown, usuarioId: number): Promise<Ajuste>;
  excluirAjuste(id: unknown, usuarioId: number): Promise<void>;
}
