import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import type { DadosPendencia, Pendencia } from "../../../shared/regras/pendencias.js";

// Acesso ao banco: os colaboradores ativos, com o que a regra precisa
export interface IPendenciaRepository {
  listarDados(): Promise<DadosPendencia[]>;
}

// O filtro é "unknown": vem da URL sem validar. O perfil decide se os exames aparecem
export interface IPendenciaService {
  listar(filtro: unknown, perfil: Perfil): Promise<Pendencia[]>;
}
