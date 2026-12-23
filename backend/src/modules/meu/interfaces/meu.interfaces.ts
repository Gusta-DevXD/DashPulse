import type { PeriodoFerias } from "../../../shared/regras/ferias.js";
import type { Pendencia } from "../../../shared/regras/pendencias.js";

export interface Cadastro {
  nome: string;
  cargo: string;
  dataAdmissao: string;
  tipoContrato: "CLT" | "ESTAGIO";
  dataFim: string | null;
  salario: string; // no estágio, é o valor da bolsa
}

export interface MinhaFalta {
  data: string;
  justificada: boolean;
  motivo: string | null;
}

export interface MeuVale {
  mes: string; // AAAA-MM, só de mês fechado
  tipoNome: string;
  total: string;
  pagoEm: string | null;
}

// Tudo o que o banco guarda sobre o colaborador ligado ao usuário
export interface RegistroDoUsuario {
  colaboradorId: number;
  ativo: boolean;
  cadastro: Cadastro;
  ferias: { inicio: string; fim: string }[];
  faltas: MinhaFalta[];
  vencimentoExame: string | null; // do exame realizado mais recente
  vales: MeuVale[];
}

export interface MeusDados {
  cadastro: Cadastro;
  ferias: {
    periodos: PeriodoFerias[]; // só os que têm saldo e prazo aberto
    historico: { inicio: string; fim: string; dias: number }[];
  };
  faltas: MinhaFalta[];
  vales: MeuVale[];
}

// Acesso ao banco. Recebe o usuário, nunca o colaborador: não há como pedir os dados de outro.
// null: o usuário não está ligado a um colaborador
export interface IMeuRepository {
  buscar(usuarioId: number): Promise<RegistroDoUsuario | null>;
}

// O filtro é "unknown": vem da URL sem validar
export interface IMeuService {
  dados(usuarioId: number): Promise<MeusDados>;
  pendencias(usuarioId: number, filtro: unknown): Promise<Pendencia[]>;
}
