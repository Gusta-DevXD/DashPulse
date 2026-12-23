import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import type { CargoInput } from "../dto/cargo.dto.js";
import type { EntradaHistorico, RegistroCargo } from "../../../shared/regras/historico-cargo.js";

// Cargo como a API devolve
export interface Cargo {
  id: number;
  nome: string;
  descricao: string | null;
  salarioReferencia: string; // texto ("3500.00") para não perder precisão
  cargaHorariaSemanal: number;
}

// Nas consultas o salário de referência pode não vir: o GESTOR não vê
export type CargoConsulta = Omit<Cargo, "salarioReferencia"> & { salarioReferencia?: string };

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
  historico(id: number): Promise<RegistroCargo[]>; // do mais antigo para o mais novo
}

// Regras de negócio. id e dados são "unknown" porque vêm da requisição
// e ainda não foram validados. O perfil decide se o salário aparece
export interface ICargoService {
  listar(perfil: Perfil): Promise<CargoConsulta[]>;
  buscarPorId(id: unknown, perfil: Perfil): Promise<CargoConsulta>;
  criar(dados: unknown, usuarioId: number): Promise<Cargo>;
  editar(id: unknown, dados: unknown, usuarioId: number): Promise<Cargo>;
  excluir(id: unknown, usuarioId: number): Promise<void>;
  historico(id: unknown): Promise<EntradaHistorico[]>;
}
