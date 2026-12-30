import type { DiaEspelho } from "../../../shared/regras/espelho.js";
import type { Jornada, Marcacao } from "../../../shared/regras/horas.js";
import type { totalizar } from "../../../shared/regras/horas.js";

// O que o repository lê para o cálculo. horario null: o colaborador não tem horário
export interface DadosBrutos {
  colaborador: {
    id: number;
    nome: string;
    ativo: boolean;
    admissao: string; // AAAA-MM-DD
    horario: { id: number; nome: string; jornada: Jornada } | null;
  };
  marcacoes: Marcacao[];
  feriados: string[];
  ausencias: { inicio: string; fim: string }[];
  faltasJustificadas: string[];
}

// O espelho como vai para o cliente. Tudo em minutos inteiros; a tela formata HH:MM
export interface Espelho {
  colaborador: { id: number; nome: string };
  horario: { id: number; nome: string };
  de: string;
  ate: string;
  dias: DiaEspelho[];
  totais: ReturnType<typeof totalizar>;
}

// O mês de um colaborador na lista da equipe. Sem horário não há cálculo: dias vazio e totais null
export interface HorasDoColaborador {
  colaborador: { id: number; nome: string; ativo: boolean };
  horario: { id: number; nome: string } | null;
  dias: DiaEspelho[];
  totais: Espelho["totais"] | null;
}

export interface EspelhoDaEquipe {
  mes: string; // AAAA-MM
  de: string;
  ate: string;
  colaboradores: HorasDoColaborador[];
}

// Só leitura. null = o colaborador não existe
export interface IHorasRepository {
  dadosDoEspelho(colaboradorId: number, de: string, ate: string): Promise<DadosBrutos | null>;
  dadosDaEquipe(de: string, ate: string): Promise<DadosBrutos[]>;
  colaboradorDoUsuario(usuarioId: number): Promise<number | null>;
}

// filtro é "unknown": vem da URL sem validar
export interface IHorasService {
  espelho(filtro: unknown): Promise<Espelho>;
  meuEspelho(usuarioId: number, filtro: unknown): Promise<Espelho>;
  espelhoDoColaborador(colaboradorId: number, de: string, ate: string): Promise<Espelho>;
  espelhoDaEquipe(filtro: unknown): Promise<EspelhoDaEquipe>;
}
