import type { Operacao, RegistroAlteracao } from "../../../shared/regras/alteracoes.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";

// De quem ou do que é a alteração
export interface Descricao {
  tipo: "FERIAS" | "AFASTAMENTO" | "ATESTADO" | null; // só em ausência e em solicitação
  nome: string | null; // do colaborador ou do próprio registro
  colaboradorId: number | null; // para a tela abrir o cadastro
}

// Uma linha da tela. Os detalhes da auditoria (salário, CPF, motivo) não entram aqui
export type Alteracao = Omit<Operacao, "id"> & Descricao;

export interface IAlteracaoRepository {
  ultimosRegistros(entidades: string[]): Promise<RegistroAlteracao[]>; // do mais novo para o mais antigo
  descrever(ids: number[]): Promise<Map<number, Descricao>>; // pelo id do registro da auditoria
}

export interface IAlteracaoService {
  listar(perfil: Perfil): Promise<Alteracao[]>;
}
