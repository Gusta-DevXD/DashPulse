import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { Jornada } from "../../../shared/regras/horas.js";
import type { DadosBrutos, IHorasRepository } from "../interfaces/horas.interfaces.js";

// As datas saem como texto, lidas em UTC, como nos outros módulos
const DIA = (coluna: string) => `to_char(${coluna} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;
// O caminho de volta: o texto do parâmetro vira a data gravada
const EM_UTC = (parametro: string) => `(${parametro}::timestamp AT TIME ZONE 'UTC')`;

interface LinhaColaborador {
  id: number;
  nome: string;
  ativo: boolean;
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

// Separa as linhas por colaborador, na ordem em que vieram
function porColaborador<T extends { colaboradorId: number }>(linhas: T[]): (id: number) => T[] {
  const grupos = new Map<number, T[]>();
  for (const linha of linhas) {
    const grupo = grupos.get(linha.colaboradorId);
    if (grupo) grupo.push(linha);
    else grupos.set(linha.colaboradorId, [linha]);
  }
  return (id) => grupos.get(id) ?? [];
}

export class HorasRepository implements IHorasRepository {
  async dadosDoEspelho(colaboradorId: number, de: string, ate: string): Promise<DadosBrutos | null> {
    const [dados] = await this.ler("c.id = $1", [colaboradorId], de, ate);
    return dados ?? null;
  }

  // Os ativos já admitidos no período e os inativos que bateram ponto nele: quem saiu
  // no meio do mês ainda tem horas a receber
  async dadosDaEquipe(de: string, ate: string): Promise<DadosBrutos[]> {
    return this.ler(
      `(c.ativo AND c."dataAdmissao" <= ${EM_UTC("$2")})
       OR (NOT c.ativo AND EXISTS (
         SELECT 1 FROM "Marcacao" m
         WHERE m."colaboradorId" = c.id AND m.data BETWEEN ${EM_UTC("$1")} AND ${EM_UTC("$2")}))`,
      [de, ate],
      de,
      ate,
    );
  }

  // Lê tudo o que o cálculo usa, uma consulta por assunto para todos os colaboradores escolhidos.
  // "quem" é uma condição escrita aqui na classe, nunca texto de fora; os valores vão em parâmetros
  private async ler(quem: string, valores: unknown[], de: string, ate: string): Promise<DadosBrutos[]> {
    // Só leitura, numa fotografia do banco: o espelho não mistura o antes e o depois de uma gravação
    return emTransacao(async (client) => {
      await client.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");

      const colaboradores = await client.query<LinhaColaborador>(
        `SELECT c.id, c.nome, c.ativo, ${DIA('c."dataAdmissao"')} AS admissao,
                h.id AS "horarioId", h.nome AS "horarioNome",
                h.domingo, h.segunda, h.terca, h.quarta, h.quinta, h.sexta, h.sabado
         FROM "Colaborador" c LEFT JOIN "Horario" h ON h.id = c."horarioId"
         WHERE ${quem} ORDER BY c.nome, c.id`,
        valores,
      );
      if (!colaboradores.rows.length) return [];

      const periodo = [colaboradores.rows.map((c) => c.id), de, ate];
      const marcacoes = await client.query<{ colaboradorId: number; data: string; hora: string }>(
        `SELECT "colaboradorId", ${DIA("data")} AS data, hora FROM "Marcacao"
         WHERE "colaboradorId" = ANY($1::int[]) AND data BETWEEN ${EM_UTC("$2")} AND ${EM_UTC("$3")}
         ORDER BY data, hora`,
        periodo,
      );
      const feriados = await client.query<{ data: string }>(
        `SELECT ${DIA("data")} AS data FROM "Feriado" WHERE data BETWEEN ${EM_UTC("$1")} AND ${EM_UTC("$2")}`,
        [de, ate],
      );
      // As ausências que cruzam o período, mesmo as que começam antes ou terminam depois
      const ausencias = await client.query<{ colaboradorId: number; inicio: string; fim: string }>(
        `SELECT "colaboradorId", ${DIA("inicio")} AS inicio, ${DIA("fim")} AS fim FROM "Ausencia"
         WHERE "colaboradorId" = ANY($1::int[]) AND inicio <= ${EM_UTC("$3")} AND fim >= ${EM_UTC("$2")}`,
        periodo,
      );
      const faltas = await client.query<{ colaboradorId: number; data: string }>(
        `SELECT "colaboradorId", ${DIA("data")} AS data FROM "Falta"
         WHERE "colaboradorId" = ANY($1::int[]) AND justificada AND data BETWEEN ${EM_UTC("$2")} AND ${EM_UTC("$3")}`,
        periodo,
      );

      const marcacoesDe = porColaborador(marcacoes.rows);
      const ausenciasDe = porColaborador(ausencias.rows);
      const faltasDe = porColaborador(faltas.rows);
      const datasDosFeriados = feriados.rows.map((f) => f.data); // valem para todos

      return colaboradores.rows.map((c) => {
        const jornada: Jornada = [c.domingo, c.segunda, c.terca, c.quarta, c.quinta, c.sexta, c.sabado];
        return {
          colaborador: {
            id: c.id,
            nome: c.nome,
            ativo: c.ativo,
            admissao: c.admissao,
            horario: c.horarioId === null ? null : { id: c.horarioId, nome: c.horarioNome!, jornada },
          },
          marcacoes: marcacoesDe(c.id).map(({ data, hora }) => ({ data, hora })),
          feriados: datasDosFeriados,
          ausencias: ausenciasDe(c.id).map(({ inicio, fim }) => ({ inicio, fim })),
          faltasJustificadas: faltasDe(c.id).map((f) => f.data),
        };
      });
    });
  }

  async colaboradorDoUsuario(usuarioId: number): Promise<number | null> {
    const { rows } = await pool.query<{ id: number }>(`SELECT id FROM "Colaborador" WHERE "usuarioId" = $1`, [usuarioId]);
    return rows[0]?.id ?? null;
  }
}
