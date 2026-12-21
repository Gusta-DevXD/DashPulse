import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { Jornada } from "../../../shared/regras/horas.js";
import type { DadosBrutos, IHorasRepository } from "../interfaces/horas.interfaces.js";

// As datas saem como texto, lidas em UTC, como nos outros módulos
const DIA = (coluna: string) => `to_char(${coluna} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;

interface LinhaColaborador {
  id: number;
  nome: string;
  admissao: string;
  horarioId: number | null;
  horarioNome: string | null;
  domingo: number;
  segunda: number;
  terca: number;
  quarta: number;
  quinta: number;
  sexta: number;
  sabado: number;
}

export class HorasRepository implements IHorasRepository {
  async dadosDoEspelho(colaboradorId: number, de: string, ate: string): Promise<DadosBrutos | null> {
    // Só leitura, numa fotografia do banco: o espelho não mistura o antes e o depois de uma gravação
    return emTransacao(async (client) => {
      await client.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");

      const colaborador = await client.query<LinhaColaborador>(
        `SELECT c.id, c.nome, ${DIA('c."dataAdmissao"')} AS admissao,
                h.id AS "horarioId", h.nome AS "horarioNome",
                h.domingo, h.segunda, h.terca, h.quarta, h.quinta, h.sexta, h.sabado
         FROM "Colaborador" c LEFT JOIN "Horario" h ON h.id = c."horarioId"
         WHERE c.id = $1`,
        [colaboradorId],
      );
      const linha = colaborador.rows[0];
      if (!linha) return null;

      // Condição de período. "de" e "ate" são os números dos parâmetros ($2 e $3, ou $1 e $2)
      const noPeriodo = (coluna: string, de: number, ate: number) =>
        `${coluna} >= ($${de}::timestamp AT TIME ZONE 'UTC') AND ${coluna} <= ($${ate}::timestamp AT TIME ZONE 'UTC')`;

      const marcacoes = await client.query<{ data: string; hora: string }>(
        `SELECT ${DIA("data")} AS data, hora FROM "Marcacao"
         WHERE "colaboradorId" = $1 AND ${noPeriodo("data", 2, 3)} ORDER BY data, hora`,
        [colaboradorId, de, ate],
      );
      const feriados = await client.query<{ data: string }>(
        `SELECT ${DIA("data")} AS data FROM "Feriado" WHERE ${noPeriodo("data", 1, 2)}`,
        [de, ate],
      );
      // As ausências que cruzam o período, mesmo as que começam antes ou terminam depois
      const ausencias = await client.query<{ inicio: string; fim: string }>(
        `SELECT ${DIA("inicio")} AS inicio, ${DIA("fim")} AS fim FROM "Ausencia"
         WHERE "colaboradorId" = $1
           AND inicio <= ($3::timestamp AT TIME ZONE 'UTC') AND fim >= ($2::timestamp AT TIME ZONE 'UTC')`,
        [colaboradorId, de, ate],
      );
      const faltas = await client.query<{ data: string }>(
        `SELECT ${DIA("data")} AS data FROM "Falta"
         WHERE "colaboradorId" = $1 AND justificada AND ${noPeriodo("data", 2, 3)}`,
        [colaboradorId, de, ate],
      );

      const jornada: Jornada = [linha.domingo, linha.segunda, linha.terca, linha.quarta, linha.quinta, linha.sexta, linha.sabado];
      return {
        colaborador: {
          id: linha.id,
          nome: linha.nome,
          admissao: linha.admissao,
          horario: linha.horarioId === null ? null : { id: linha.horarioId, nome: linha.horarioNome!, jornada },
        },
        marcacoes: marcacoes.rows,
        feriados: feriados.rows.map((f) => f.data),
        ausencias: ausencias.rows,
        faltasJustificadas: faltas.rows.map((f) => f.data),
      };
    });
  }

  async colaboradorDoUsuario(usuarioId: number): Promise<number | null> {
    const { rows } = await pool.query<{ id: number }>(`SELECT id FROM "Colaborador" WHERE "usuarioId" = $1`, [usuarioId]);
    return rows[0]?.id ?? null;
  }
}
