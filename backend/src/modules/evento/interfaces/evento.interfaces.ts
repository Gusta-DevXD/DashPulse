import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import type { EventoInput } from "../dto/evento.dto.js";

// Um usuário como aparece na reunião: o nome do colaborador ligado a ele ou, sem vínculo, o e-mail
export interface Pessoa {
  id: number;
  nome: string;
}

// Reunião como a API devolve
export interface Evento {
  id: number;
  titulo: string;
  data: string; // AAAA-MM-DD
  horaInicio: string; // HH:MM
  horaFim: string;
  local: string | null;
  descricao: string | null;
  criadoPor: Pessoa;
  participantes: Pessoa[];
}

// Quem pede a alteração: o GESTOR só mexe nas reuniões que criou
export type Autor = { id: number; perfil: Perfil };

// O repository chama estas funções dentro da transação; se lançarem erro, nada é gravado
export type ValidarDono = (criadoPorId: number) => void;
export type ValidarConvidados = (invalidos: number[]) => void; // ids inativos ou inexistentes

// Acesso ao banco. O usuarioId vai nas alterações para a auditoria
export interface IEventoRepository {
  listar(de: string, ate: string): Promise<Evento[]>;
  listarConvidaveis(): Promise<Pessoa[]>;
  buscarPorId(id: number): Promise<Evento | null>;
  criar(dados: EventoInput, usuarioId: number, validarConvidados: ValidarConvidados): Promise<Evento>;
  editar(
    id: number, dados: EventoInput, usuarioId: number, validarDono: ValidarDono, validarConvidados: ValidarConvidados,
  ): Promise<Evento | null>; // null = não existe
  excluir(id: number, usuarioId: number, validarDono: ValidarDono): Promise<boolean>; // false = não existe
}

// id, dados e filtro são "unknown": vêm da requisição sem validar
export interface IEventoService {
  listar(filtro: unknown): Promise<Evento[]>;
  listarConvidaveis(): Promise<Pessoa[]>;
  buscarPorId(id: unknown): Promise<Evento>;
  criar(dados: unknown, autor: Autor): Promise<Evento>;
  editar(id: unknown, dados: unknown, autor: Autor): Promise<Evento>;
  excluir(id: unknown, autor: Autor): Promise<void>;
}
