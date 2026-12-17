import type { CargoInput } from "../dto/cargo.dto.js";

// Cargo como a API devolve
export interface Cargo {
  id: number;
  nome: string;
  descricao: string | null;
  salarioReferencia: string; // texto ("3500.00") para não perder precisão
  cargaHorariaSemanal: number;
}

// O repository descobre se há estagiário ativo no cargo e o service decide.
// Se lançar erro, a edição é desfeita
export type ValidarEstagiarios = (temEstagiarioAtivo: boolean) => void;

// Acesso ao banco. O usuarioId vai nas alterações para a auditoria
export interface ICargoRepository {
  listar(): Promise<Cargo[]>;
  buscarPorId(id: number): Promise<Cargo | null>;
  criar(dados: CargoInput, usuarioId: number): Promise<Cargo>;
  editar(id: number, dados: CargoInput, usuarioId: number, validarEstagiarios: ValidarEstagiarios): Promise<Cargo | null>; // null = não existe
  excluir(id: number, usuarioId: number): Promise<boolean>; // false = não existe
}

// Regras de negócio. id e dados são "unknown" porque vêm da requisição
// e ainda não foram validados
export interface ICargoService {
  listar(): Promise<Cargo[]>;
  buscarPorId(id: unknown): Promise<Cargo>;
  criar(dados: unknown, usuarioId: number): Promise<Cargo>;
  editar(id: unknown, dados: unknown, usuarioId: number): Promise<Cargo>;
  excluir(id: unknown, usuarioId: number): Promise<void>;
}
