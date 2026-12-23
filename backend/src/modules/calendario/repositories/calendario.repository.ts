import { pool } from "../../../shared/database/pool.js";
import type { DadosCalendario, Fontes } from "../../../shared/regras/calendario.js";
import type { ICalendarioRepository } from "../interfaces/calendario.interfaces.js";

// Uma fonte que o perfil não vê nem chega a ser consultada
const nada = <T>() => Promise.resolve({ rows: [] as T[] });
const DIA = (coluna: string) => `to_char(${coluna} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;
const NO_MES = (coluna: string) =>
  `${coluna} >= $1::timestamp AT TIME ZONE 'UTC' AND ${coluna} <= $2::timestamp AT TIME ZONE 'UTC'`;

// As datas saem como texto, lidas em UTC, como nos outros módulos
export class CalendarioRepository implements ICalendarioRepository {
  async listar(de: string, ate: string, fontes: Fontes, usuarioId: number): Promise<DadosCalendario> {
    const tipos = [...(fontes.ferias ? ["FERIAS"] : []), ...(fontes.afastamentos ? ["AFASTAMENTO"] : [])];

    const [feriados, reunioes, ausencias, exames] = await Promise.all([
      pool.query<DadosCalendario["feriados"][number]>(
        `SELECT ${DIA("data")} AS data, nome FROM "Feriado" WHERE ${NO_MES("data")}`,
        [de, ate],
      ),
      // $3 nulo: todas as reuniões; senão, só aquelas em que o usuário é convidado
      pool.query<DadosCalendario["reunioes"][number]>(
        `SELECT e.id, e.titulo, ${DIA("e.data")} AS data, e."horaInicio", e."horaFim", e.local
         FROM "Evento" e
         WHERE ${NO_MES("e.data")}
           AND ($3::int IS NULL OR EXISTS (
             SELECT 1 FROM "EventoParticipante" p WHERE p."eventoId" = e.id AND p."usuarioId" = $3))`,
        [de, ate, fontes.reunioes === "TODAS" ? null : usuarioId],
      ),
      // Ausências de colaboradores ativos que encostam no mês (começam antes ou terminam depois)
      tipos.length === 0
        ? nada<DadosCalendario["ausencias"][number]>()
        : pool.query<DadosCalendario["ausencias"][number]>(
            `SELECT a.tipo, ${DIA("a.inicio")} AS inicio, ${DIA("a.fim")} AS fim, c.nome AS "colaboradorNome", a.motivo
             FROM "Ausencia" a JOIN "Colaborador" c ON c.id = a."colaboradorId"
             WHERE c.ativo AND a.tipo::text = ANY($3::text[])
               AND a.inicio <= $2::timestamp AT TIME ZONE 'UTC' AND a.fim >= $1::timestamp AT TIME ZONE 'UTC'`,
            [de, ate, tipos],
          ),
      // Vencimento do exame realizado mais recente de cada ativo (a regra das pendências)
      !fontes.exames
        ? nada<DadosCalendario["exames"][number]>()
        : pool.query<DadosCalendario["exames"][number]>(
            `SELECT nome AS "colaboradorNome", ${DIA("venc")} AS vencimento FROM (
               SELECT DISTINCT ON (e."colaboradorId") c.nome, e."dataVencimento" AS venc
               FROM "Exame" e JOIN "Colaborador" c ON c.id = e."colaboradorId"
               WHERE c.ativo AND e."dataRealizacao" IS NOT NULL
               ORDER BY e."colaboradorId", e."dataRealizacao" DESC, e.id DESC
             ) ultimo
             WHERE ${NO_MES("venc")}`,
            [de, ate],
          ),
    ]);

    return { feriados: feriados.rows, reunioes: reunioes.rows, ausencias: ausencias.rows, exames: exames.rows };
  }
}
