import type { PoolClient } from "pg";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { AusenciaInput } from "../dto/ausencia.dto.js";
import type {
  Ausencia, ConferenciaAusencia, FiltroAusencia, IAusenciaRepository, ValidarAusencia,
} from "../interfaces/ausencia.interfaces.js";

// As datas saem como texto, lidas em UTC, como no módulo de colaboradores
const SELECT = `
  SELECT a.id, a."colaboradorId", c.nome AS "colaboradorNome", a.tipo,
         to_char(a.inicio AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS inicio,
         to_char(a.fim AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS fim,
         a.motivo
  FROM "Ausencia" a JOIN "Colaborador" c ON c.id = a."colaboradorId"`;

// Valores de $1 a $5, na ordem usada no INSERT e no UPDATE
const valores = (d: AusenciaInput) => [d.colaboradorId, d.tipo, d.inicio, d.fim, d.motivo];

// Busca uma ausência pela conexão recebida (o pool ou a transação)
async function buscar(banco: Pick<PoolClient, "query">, id: number): Promise<Ausencia | null> {
  const { rows } = await banco.query<Ausencia>(`${SELECT} WHERE a.id = $1`, [id]);
  return rows[0] ?? null;
}

// Trava o colaborador e confere admissão e sobreposição antes de gravar.
// Duas gravações para a mesma pessoa esperam uma pela outra, e a segunda vê a primeira.
// "ignorar" é a própria ausência, na edição
async function conferir(client: PoolClient, dados: AusenciaInput, ignorar: number | null): Promise<ConferenciaAusencia> {
  const colaborador = await client.query<{ admissao: string }>(
    `SELECT to_char("dataAdmissao" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS admissao
     FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
    [dados.colaboradorId],
  );
  const admissao = colaborador.rows[0]?.admissao ?? null;
  if (!admissao) return { admissao, sobrepoe: false, temFalta: false };

  // Dois períodos se sobrepõem quando cada um começa antes de o outro terminar
  const outra = await client.query(
    `SELECT 1 FROM "Ausencia"
     WHERE "colaboradorId" = $1 AND id IS DISTINCT FROM $2::int
       AND inicio <= $4::timestamp AT TIME ZONE 'UTC' AND fim >= $3::timestamp AT TIME ZONE 'UTC'
     LIMIT 1`,
    [dados.colaboradorId, ignorar, dados.inicio, dados.fim],
  );
  // Uma falta nesses dias seria uma contradição: a pessoa estaria de férias ou afastada
  const falta = await client.query(
    `SELECT 1 FROM "Falta"
     WHERE "colaboradorId" = $1
       AND data >= $2::timestamp AT TIME ZONE 'UTC' AND data <= $3::timestamp AT TIME ZONE 'UTC'
     LIMIT 1`,
    [dados.colaboradorId, dados.inicio, dados.fim],
  );
  return { admissao, sobrepoe: outra.rows.length > 0, temFalta: falta.rows.length > 0 };
}

// Os valores vão sempre em $1, $2..., nunca colados no SQL
export class AusenciaRepository implements IAusenciaRepository {
  async listar({ colaboradorId, tipo }: FiltroAusencia): Promise<Ausencia[]> {
    // Filtro nulo: sem esse filtro
    const { rows } = await pool.query<Ausencia>(
      `${SELECT}
       WHERE ($1::int IS NULL OR a."colaboradorId" = $1) AND ($2::text IS NULL OR a.tipo = $2)
       ORDER BY a.inicio DESC, c.nome, a.id`,
      [colaboradorId ?? null, tipo ?? null],
    );
    return rows;
  }

  buscarPorId(id: number): Promise<Ausencia | null> {
    return buscar(pool, id);
  }

  async criar(dados: AusenciaInput, usuarioId: number, validar: ValidarAusencia): Promise<Ausencia> {
    return emTransacao(async (client) => {
      validar(await conferir(client, dados, null));

      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "Ausencia" ("colaboradorId", tipo, inicio, fim, motivo)
         VALUES ($1, $2, $3::timestamp AT TIME ZONE 'UTC', $4::timestamp AT TIME ZONE 'UTC', $5) RETURNING id`,
        valores(dados),
      );
      const id = rows[0]!.id; // o INSERT que não falha sempre devolve a linha
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Ausencia", entidadeId: id });
      return (await buscar(client, id))!; // acabou de ser criada
    });
  }

  async editar(id: number, dados: AusenciaInput, usuarioId: number, validar: ValidarAusencia): Promise<Ausencia | null> {
    return emTransacao(async (client) => {
      // Guarda como estava, para a auditoria, e trava só a linha da ausência até o UPDATE
      const atual = await client.query<Ausencia>(`${SELECT} WHERE a.id = $1 FOR NO KEY UPDATE OF a`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return null; // não existe: nada mudou, então nada a registrar

      validar(await conferir(client, dados, id));

      await client.query(
        `UPDATE "Ausencia"
         SET "colaboradorId" = $1, tipo = $2, inicio = $3::timestamp AT TIME ZONE 'UTC',
             fim = $4::timestamp AT TIME ZONE 'UTC', motivo = $5
         WHERE id = $6`,
        [...valores(dados), id],
      );
      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "Ausencia", entidadeId: id, detalhes: { anterior } });
      return (await buscar(client, id))!; // a linha está travada, então ainda existe
    });
  }

  async excluir(id: number, usuarioId: number): Promise<boolean> {
    return emTransacao(async (client) => {
      // Lê antes de apagar, com o nome do colaborador, para guardar na auditoria
      const atual = await client.query<Ausencia>(`${SELECT} WHERE a.id = $1 FOR UPDATE OF a`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return false;

      await client.query(`DELETE FROM "Ausencia" WHERE id = $1`, [id]);
      await registrarAuditoria(client, { usuarioId, acao: "EXCLUIR", entidade: "Ausencia", entidadeId: id, detalhes: { anterior } });
      return true;
    });
  }
}
