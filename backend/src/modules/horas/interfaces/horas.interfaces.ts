import type { DiaEspelho } from "../../../shared/regras/espelho.js";
import type { Jornada, Marcacao } from "../../../shared/regras/horas.js";
import type { totalizar } from "../../../shared/regras/horas.js";

// O que o repository lê para o cálculo. horario null: o colaborador não tem horário
export interface DadosBrutos {
  colaborador: {
    id: number;
    nome: string;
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

// Só leitura. null = o colaborador não existe
export interface IHorasRepository {
  dadosDoEspelho(colaboradorId: number, de: string, ate: string): Promise<DadosBrutos | null>;
  colaboradorDoUsuario(usuarioId: number): Promise<number | null>;
}

// filtro é "unknown": vem da URL sem validar
export interface IHorasService {
  espelho(filtro: unknown): Promise<Espelho>;
  meuEspelho(usuarioId: number, filtro: unknown): Promise<Espelho>;
  espelhoDoColaborador(colaboradorId: number, de: string, ate: string): Promise<Espelho>;
}
