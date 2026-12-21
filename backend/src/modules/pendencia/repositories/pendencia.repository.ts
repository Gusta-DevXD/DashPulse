import { pool } from "../../../shared/database/pool.js";
import type { DadosPendencia } from "../../../shared/regras/pendencias.js";
import type { IPendenciaRepository } from "../interfaces/pendencia.interfaces.js";

// As datas saem como texto, lidas em UTC, como nos outros módulos.
// Três consultas simples, juntadas aqui, em vez de um SQL só com agregações
export class PendenciaRepository implements IPendenciaRepository {
  async listarDados(): Promise<DadosPendencia[]> {
    const [colaboradores, exames, ferias, faltas] = await Promise.all([
      pool.query<Omit<DadosPendencia, "vencimentoExame" | "ferias" | "faltas">>(
        `SELECT id, nome, "tipoContrato",
                to_char("dataAdmissao" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS admissao,
                to_char("dataFim" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "dataFim"
         FROM "Colaborador" WHERE ativo ORDER BY id`,
      ),
      // Vencimento do exame realizado mais recente de cada um (o que vale agora)
      pool.query<{ colaboradorId: number; vencimento: string | null }>(
        `SELECT DISTINCT ON (e."colaboradorId") e."colaboradorId",
                to_char(e."dataVencimento" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS vencimento
         FROM "Exame" e JOIN "Colaborador" c ON c.id = e."colaboradorId"
         WHERE c.ativo AND e."dataRealizacao" IS NOT NULL
         ORDER BY e."colaboradorId", e."dataRealizacao" DESC, e.id DESC`,
      ),
      pool.query<{ colaboradorId: number; inicio: string; fim: string }>(
        `SELECT a."colaboradorId",
                to_char(a.inicio AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS inicio,
                to_char(a.fim AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS fim
         FROM "Ausencia" a JOIN "Colaborador" c ON c.id = a."colaboradorId"
         WHERE c.ativo AND c."tipoContrato" = 'CLT' AND a.tipo = 'FERIAS'`,
      ),
      // Faltas injustificadas dos CLT ativos: só elas reduzem as férias (art. 130)
      pool.query<{ colaboradorId: number; data: string }>(
        `SELECT f."colaboradorId", to_char(f.data AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS data
         FROM "Falta" f JOIN "Colaborador" c ON c.id = f."colaboradorId"
         WHERE c.ativo AND c."tipoContrato" = 'CLT' AND NOT f.justificada`,
      ),
    ]);

    const vencimentos = new Map(exames.rows.map((e) => [e.colaboradorId, e.vencimento]));
    return colaboradores.rows.map((c) => ({
      ...c,
      vencimentoExame: vencimentos.get(c.id) ?? null,
      ferias: ferias.rows.filter((f) => f.colaboradorId === c.id),
      faltas: faltas.rows.filter((f) => f.colaboradorId === c.id).map((f) => f.data),
    }));
  }
}
