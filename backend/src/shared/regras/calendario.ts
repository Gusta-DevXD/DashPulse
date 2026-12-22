import type { Perfil } from "../../modules/auth/interfaces/auth.interfaces.js";

export type TipoItem = "FERIADO" | "REUNIAO" | "FERIAS" | "AFASTAMENTO" | "EXAME";

// O que cada perfil vê no calendário. Pagamentos e contas entram aqui quando existirem
export interface Fontes {
  ferias: boolean;
  afastamentos: boolean;
  motivo: boolean; // o motivo da ausência pode ser de saúde
  exames: boolean; // dado de saúde (LGPD): só ADMIN e RH
  reunioes: "TODAS" | "CONVIDADO";
}

const TUDO: Fontes = { ferias: true, afastamentos: true, motivo: true, exames: true, reunioes: "TODAS" };
const FONTES: Record<Perfil, Fontes> = {
  ADMIN: TUDO,
  RH: TUDO,
  GESTOR: { ...TUDO, motivo: false, exames: false },
  FINANCEIRO: { ...TUDO, motivo: false, exames: false, reunioes: "CONVIDADO" },
  FUNCIONARIO: { ferias: true, afastamentos: false, motivo: false, exames: false, reunioes: "CONVIDADO" },
};
export const fontesDo = (perfil: Perfil): Fontes => FONTES[perfil];

// Um item do mês. Datas AAAA-MM-DD; "fim" é inclusive e uma ausência pode passar do mês
export interface ItemCalendario {
  tipo: TipoItem;
  inicio: string;
  fim: string;
  titulo: string;
  colaboradorNome?: string;
  motivo?: string | null;
  eventoId?: number;
  horaInicio?: string;
  horaFim?: string;
  local?: string | null;
}

// O que o banco devolve, já limitado ao mês
export interface DadosCalendario {
  feriados: { data: string; nome: string }[];
  reunioes: { id: number; titulo: string; data: string; horaInicio: string; horaFim: string; local: string | null }[];
  ausencias: { tipo: "FERIAS" | "AFASTAMENTO"; inicio: string; fim: string; colaboradorNome: string; motivo: string | null }[];
  exames: { colaboradorNome: string; vencimento: string }[];
}

// No mesmo dia: feriado, reuniões pela hora, depois as pessoas
const ORDEM: TipoItem[] = ["FERIADO", "REUNIAO", "FERIAS", "AFASTAMENTO", "EXAME"];

// Monta a lista do mês. Filtra de novo pelas fontes, mesmo que o banco já tenha filtrado,
// para o motivo e os exames nunca saírem por engano
export function montarCalendario(dados: DadosCalendario, fontes: Fontes): ItemCalendario[] {
  const itens: ItemCalendario[] = [
    ...dados.feriados.map((f) => ({ tipo: "FERIADO" as const, inicio: f.data, fim: f.data, titulo: f.nome })),
    ...dados.reunioes.map((r) => ({
      tipo: "REUNIAO" as const, inicio: r.data, fim: r.data, titulo: r.titulo,
      eventoId: r.id, horaInicio: r.horaInicio, horaFim: r.horaFim, local: r.local,
    })),
  ];

  for (const a of dados.ausencias) {
    if (a.tipo === "FERIAS" ? !fontes.ferias : !fontes.afastamentos) continue;
    itens.push({
      tipo: a.tipo, inicio: a.inicio, fim: a.fim, colaboradorNome: a.colaboradorNome,
      titulo: a.tipo === "FERIAS" ? "Férias" : "Afastamento",
      ...(fontes.motivo ? { motivo: a.motivo } : {}),
    });
  }

  if (fontes.exames) {
    for (const e of dados.exames) {
      itens.push({ tipo: "EXAME", inicio: e.vencimento, fim: e.vencimento, titulo: "Vencimento do exame", colaboradorNome: e.colaboradorNome });
    }
  }

  return itens.sort(
    (a, b) =>
      a.inicio.localeCompare(b.inicio) ||
      ORDEM.indexOf(a.tipo) - ORDEM.indexOf(b.tipo) ||
      (a.horaInicio ?? "").localeCompare(b.horaInicio ?? "") ||
      (a.colaboradorNome ?? a.titulo).localeCompare(b.colaboradorNome ?? b.titulo),
  );
}
