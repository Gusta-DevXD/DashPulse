import type { PoolClient } from "pg";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import { limitesDoMes } from "../../../shared/regras/datas.js";
import type { Jornada } from "../../../shared/regras/horas.js";
import { periodoDasFaltas, type BaseVale } from "../../../shared/regras/vales.js";
import type { PagamentoInput } from "../dto/fechamento-vale.dto.js";
import type {
  DadosDoMes, GrupoVale, IFechamentoValeRepository, ItemDoMes, ItemHistorico, MesDeVales, MontarItens,
  UltimoFechamento, ValidarReabertura,
} from "../interfaces/fechamento-vale.interfaces.js";

// As datas saem como texto e entram em UTC, como nos outros módulos
const DIA = (coluna: string) => `to_char(${coluna} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;
const EM_UTC = (parametro: string) => `(${parametro}::timestamp AT TIME ZONE 'UTC')`;

const COLUNAS_ITEM = `
  i.id, i."valeId", i."colaboradorId", i."tipoNome", i.base, i.valor, i.dias, i.faltas,
  i.ajuste, i."ajusteMotivo", i.total, ${DIA('i."pagoEm"')} AS "pagoEm"`;

interface LinhaVale {
  valeId: number;
  valor: string;
  inicio: string;
  fim: string | null;
  tipoId: number;
  tipoNome: string;
  base: BaseVale;
  descontaFaltas: boolean;
  colaboradorId: number;
  usuarioId: number | null;
  nome: string;
  cpf: string;
  admissao: string;
  dataFim: string | null;
  jornada: Jornada | null;
}

async function ultimoFechamento(client: PoolClient): Promise<UltimoFechamento | null> {
  const { rows } = await client.query<UltimoFechamento>(
    `SELECT mes, ${DIA('"faltasAte"')} AS "faltasAte" FROM "FechamentoVale" ORDER BY mes DESC LIMIT 1`,
  );
  return rows[0] ?? null;
}

// Lê tudo o que a regra do cálculo precisa, agrupado por colaborador e tipo
async function lerDados(client: PoolClient, mes: string, hoje: string): Promise<DadosDoMes> {
  const ultimo = await ultimoFechamento(client);
  const { faltasDe, faltasAte } = periodoDasFaltas(mes, ultimo?.faltasAte ?? null, hoje);
  const existe = await client.query(`SELECT 1 FROM "FechamentoVale" WHERE mes = $1`, [mes]);

  // O período das faltas costuma ser anterior ao mês do vale: lê do começo de um ao fim do outro
  const limites = limitesDoMes(mes);
  const de = faltasDe < limites.de ? faltasDe : limites.de;
  const ate = faltasAte > limites.ate ? faltasAte : limites.ate;

  const vales = await client.query<LinhaVale>(
    `SELECT v.id AS "valeId", v.valor, ${DIA("v.inicio")} AS inicio, ${DIA("v.fim")} AS fim,
            t.id AS "tipoId", t.nome AS "tipoNome", t.base, t."descontaFaltas",
            c.id AS "colaboradorId", c."usuarioId", c.nome, c.cpf, ${DIA('c."dataAdmissao"')} AS admissao, ${DIA('c."dataFim"')} AS "dataFim",
            CASE WHEN h.id IS NOT NULL
              THEN json_build_array(h.domingo, h.segunda, h.terca, h.quarta, h.quinta, h.sexta, h.sabado) END AS jornada
     FROM "ValeColaborador" v
     JOIN "TipoVale" t ON t.id = v."tipoId"
     JOIN "Colaborador" c ON c.id = v."colaboradorId"
     LEFT JOIN "Horario" h ON h.id = c."horarioId"
     WHERE c.ativo AND v.inicio <= ${EM_UTC("$2")} AND (v.fim IS NULL OR v.fim >= ${EM_UTC("$1")})
     ORDER BY c.nome, c.id, t.nome, v.inicio`,
    [de, ate],
  );
  const pessoas = [...new Set(vales.rows.map((v) => v.colaboradorId))];

  const feriados = await client.query<{ data: string }>(
    `SELECT ${DIA("data")} AS data FROM "Feriado" WHERE data BETWEEN ${EM_UTC("$1")} AND ${EM_UTC("$2")}`,
    [de, ate],
  );
  const ausencias = await client.query<{ colaboradorId: number; inicio: string; fim: string }>(
    `SELECT "colaboradorId", ${DIA("inicio")} AS inicio, ${DIA("fim")} AS fim FROM "Ausencia"
     WHERE "colaboradorId" = ANY($3::int[]) AND inicio <= ${EM_UTC("$2")} AND fim >= ${EM_UTC("$1")}`,
    [de, ate, pessoas],
  );
  const faltas = await client.query<{ colaboradorId: number; data: string }>(
    `SELECT "colaboradorId", ${DIA("data")} AS data FROM "Falta"
     WHERE "colaboradorId" = ANY($3::int[]) AND data BETWEEN ${EM_UTC("$1")} AND ${EM_UTC("$2")}`,
    [faltasDe, faltasAte, pessoas],
  );

  const grupos = new Map<string, GrupoVale>();
  for (const v of vales.rows) {
    const chave = `${v.colaboradorId}/${v.tipoId}`;
    let grupo = grupos.get(chave);
    if (!grupo) {
      grupo = {
        colaboradorId: v.colaboradorId, usuarioId: v.usuarioId, nome: v.nome, cpf: v.cpf, tipoNome: v.tipoNome,
        base: v.base, descontaFaltas: v.descontaFaltas,
        admissao: v.admissao, dataFim: v.dataFim, jornada: v.jornada,
        feriados: feriados.rows.map((f) => f.data),
        ausencias: ausencias.rows.filter((a) => a.colaboradorId === v.colaboradorId),
        faltas: faltas.rows.filter((f) => f.colaboradorId === v.colaboradorId).map((f) => f.data),
        vigencias: [], valores: new Map(),
      };
      grupos.set(chave, grupo);
    }
    grupo.vigencias.push({ valeId: v.valeId, inicio: v.inicio, fim: v.fim });
    grupo.valores.set(v.valeId, v.valor);
  }
  return { ultimo, jaFechado: existe.rows.length > 0, faltasDe, faltasAte, grupos: [...grupos.values()] };
}

// Os valores vão sempre em $1, $2..., nunca colados no SQL
export class FechamentoValeRepository implements IFechamentoValeRepository {
  async buscarFechado(mes: string): Promise<MesDeVales | null> {
    // Uma consulta só: uma reabertura no meio não deixaria o mês sem os itens.
    // Os nomes vêm do cadastro atual; os valores são as cópias do fechamento
    const { rows } = await pool.query<MesDeVales>(
      `SELECT f.id, f.mes, ${DIA('f."faltasDe"')} AS "faltasDe", ${DIA('f."faltasAte"')} AS "faltasAte",
              f."fechadoEm", u.email AS "fechadoPor", NULL AS impedimento,
              NOT EXISTS (SELECT 1 FROM "FechamentoVale" d WHERE d.mes > f.mes)
                AND NOT EXISTS (SELECT 1 FROM "ItemVale" i WHERE i."fechamentoId" = f.id AND i."pagoEm" IS NOT NULL) AS "podeReabrir",
              (SELECT json_agg(x ORDER BY x.nome, x."colaboradorId", x."tipoNome", x.id) FROM (
                 SELECT i.id, i."valeId", i."colaboradorId", c.nome, c.cpf, i."tipoNome", i.base, i.valor::text AS valor,
                        i.dias, i.faltas, i.ajuste::text AS ajuste, i."ajusteMotivo", i.total::text AS total,
                        ${DIA('i."pagoEm"')} AS "pagoEm"
                 FROM "ItemVale" i JOIN "Colaborador" c ON c.id = i."colaboradorId"
                 WHERE i."fechamentoId" = f.id) x) AS itens
       FROM "FechamentoVale" f JOIN "Usuario" u ON u.id = f."fechadoPorId"
       WHERE f.mes = $1`,
      [mes],
    );
    return rows[0] ?? null;
  }

  async dadosDoMes(mes: string, hoje: string): Promise<DadosDoMes> {
    return emTransacao(async (client) => {
      // Só leitura, numa fotografia do banco: a prévia não mistura o antes e o depois de uma gravação
      await client.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
      return lerDados(client, mes, hoje);
    });
  }

  async fechar(mes: string, hoje: string, usuarioId: number, montar: MontarItens): Promise<void> {
    await emTransacao(async (client) => {
      // Um fechamento ou reabertura por vez. As consultas continuam liberadas
      await client.query(`LOCK TABLE "FechamentoVale" IN SHARE ROW EXCLUSIVE MODE`);
      // Quem estiver editando um vale do mês termina antes; quem vier depois espera e já o encontra fechado
      const { ate, de } = limitesDoMes(mes);
      await client.query(
        `SELECT 1 FROM "ValeColaborador"
         WHERE inicio <= ${EM_UTC("$2")} AND (fim IS NULL OR fim >= ${EM_UTC("$1")}) ORDER BY id FOR UPDATE`,
        [de, ate],
      );

      const dados = await lerDados(client, mes, hoje);
      const itens = montar(dados);

      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "FechamentoVale" (mes, "faltasDe", "faltasAte", "fechadoPorId")
         VALUES ($1, ${EM_UTC("$2")}, ${EM_UTC("$3")}, $4) RETURNING id`,
        [mes, dados.faltasDe, dados.faltasAte, usuarioId],
      );
      const id = rows[0]!.id; // o INSERT que não falha sempre devolve a linha

      // Todos os itens num INSERT só: o banco abre a lista em linhas
      await client.query(
        `INSERT INTO "ItemVale" ("fechamentoId", "valeId", "colaboradorId", "tipoNome", base, valor, dias, faltas, ajuste, "ajusteMotivo", total)
         SELECT $1, x."valeId", x."colaboradorId", x."tipoNome", x.base, x.valor, x.dias, x.faltas, x.ajuste, x."ajusteMotivo", x.total
         FROM jsonb_populate_recordset(NULL::"ItemVale", $2::jsonb) x`,
        [id, JSON.stringify(itens)],
      );
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "FechamentoVale", entidadeId: id, detalhes: { mes } });
    });
  }

  async reabrir(id: number, usuarioId: number, validar: ValidarReabertura): Promise<boolean> {
    return emTransacao(async (client) => {
      await client.query(`LOCK TABLE "FechamentoVale" IN SHARE ROW EXCLUSIVE MODE`);
      // Um pagamento em andamento trava esta linha: espera ele terminar
      const { rows } = await client.query<{ mes: string }>(
        `SELECT id, mes, ${DIA('"faltasDe"')} AS "faltasDe", ${DIA('"faltasAte"')} AS "faltasAte", "fechadoPorId", "fechadoEm"
         FROM "FechamentoVale" WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const fechamento = rows[0];
      if (!fechamento) return false;

      const itens = await client.query<ItemDoMes>(`SELECT ${COLUNAS_ITEM} FROM "ItemVale" i WHERE i."fechamentoId" = $1 ORDER BY i.id`, [id]);
      const ultimo = await ultimoFechamento(client);
      validar({ ultimo: ultimo?.mes === fechamento.mes, pago: itens.rows.some((i) => i.pagoEm !== null) });

      await client.query(`DELETE FROM "FechamentoVale" WHERE id = $1`, [id]); // leva os itens junto
      await registrarAuditoria(client, {
        usuarioId, acao: "EXCLUIR", entidade: "FechamentoVale", entidadeId: id,
        detalhes: { anterior: { ...fechamento, itens: itens.rows } },
      });
      return true;
    });
  }

  async marcarPagamento(id: number, dados: PagamentoInput, usuarioId: number): Promise<string | false | null> {
    return emTransacao(async (client) => {
      // Trava o fechamento: não dá para reabrir enquanto se marca um pagamento
      const { rows } = await client.query<{ mes: string }>(`SELECT mes FROM "FechamentoVale" WHERE id = $1 FOR UPDATE`, [id]);
      if (!rows[0]) return null;

      const ids = [...new Set(dados.itens)];
      const anteriores = await client.query<{ id: number; pagoEm: string | null }>(
        `SELECT id, ${DIA('"pagoEm"')} AS "pagoEm" FROM "ItemVale" WHERE "fechamentoId" = $1 AND id = ANY($2::int[]) ORDER BY id`,
        [id, ids],
      );
      if (anteriores.rows.length !== ids.length) return false;

      await client.query(`UPDATE "ItemVale" SET "pagoEm" = ${EM_UTC("$1")} WHERE id = ANY($2::int[])`, [dados.pagoEm, ids]);
      await registrarAuditoria(client, {
        usuarioId, acao: "EDITAR", entidade: "FechamentoVale", entidadeId: id,
        detalhes: { pagoEm: dados.pagoEm, anterior: { itens: anteriores.rows } },
      });
      return rows[0].mes;
    });
  }

  async historico(colaboradorId: number): Promise<ItemHistorico[]> {
    const { rows } = await pool.query<ItemHistorico>(
      `SELECT f.mes, ${COLUNAS_ITEM} FROM "ItemVale" i JOIN "FechamentoVale" f ON f.id = i."fechamentoId"
       WHERE i."colaboradorId" = $1 ORDER BY f.mes DESC, i."tipoNome", i.id`,
      [colaboradorId],
    );
    return rows;
  }
}
