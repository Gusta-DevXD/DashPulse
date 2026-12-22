import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import type { DadosCalendario, Fontes, ItemCalendario } from "../../../shared/regras/calendario.js";

// Acesso ao banco: só consulta as fontes que o perfil vê. O usuarioId filtra as reuniões "CONVIDADO"
export interface ICalendarioRepository {
  listar(de: string, ate: string, fontes: Fontes, usuarioId: number): Promise<DadosCalendario>;
}

// O filtro é "unknown": vem da URL sem validar
export interface ICalendarioService {
  listar(filtro: unknown, usuario: { id: number; perfil: Perfil }): Promise<ItemCalendario[]>;
}
