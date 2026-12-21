import type { EdicaoMarcacaoInput, FiltroMarcacao, MarcacaoInput } from "../dto/marcacao.dto.js";

// Marcação como sai do banco, com o nome do colaborador para a lista
export interface Marcacao {
  id: number;
  colaboradorId: number;
  colaboradorNome: string;
  data: string; // AAAA-MM-DD
  hora: string; // HH:MM
  origem: "MANUAL" | "RELOGIO";
}

// O que o repository descobre na transação para o service decidir.
// admissao null: o colaborador não existe
export type ConferenciaMarcacao = { admissao: string | null; duplicada: boolean };
// Se lançar erro, nada é gravado
export type ValidarMarcacao = (conferencia: ConferenciaMarcacao) => void;

// Acesso ao banco. O usuarioId vai nas alterações para a auditoria (RF05)
export interface IMarcacaoRepository {
  listar(filtro: FiltroMarcacao): Promise<Marcacao[]>;
  buscarPorId(id: number): Promise<Marcacao | null>;
  criar(dados: MarcacaoInput, usuarioId: number, validar: ValidarMarcacao): Promise<Marcacao>;
  editar(id: number, dados: EdicaoMarcacaoInput, usuarioId: number, validar: ValidarMarcacao): Promise<Marcacao | null>; // null = não existe
  excluir(id: number, usuarioId: number): Promise<boolean>; // false = não existe
}

// id, dados e filtro são "unknown": vêm da requisição sem validar
export interface IMarcacaoService {
  listar(filtro: unknown): Promise<Marcacao[]>;
  buscarPorId(id: unknown): Promise<Marcacao>;
  criar(dados: unknown, usuarioId: number): Promise<Marcacao>;
  editar(id: unknown, dados: unknown, usuarioId: number): Promise<Marcacao>;
  excluir(id: unknown, usuarioId: number): Promise<void>;
}
