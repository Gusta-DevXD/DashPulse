import type { PoolClient } from "pg";
import { excluirAnexos, moverAnexos } from "../../../shared/database/anexos.js";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { FaltaInput } from "../dto/falta.dto.js";
import type { ConferenciaFalta, Falta, FiltroFalta, IFaltaRepository, ValidarFalta } from "../interfaces/falta.interfaces.js";

// A data sai como texto, lida em UTC, como nos outros módulos
const SELECT = `
  SELECT f.id, f."colaboradorId", c.nome AS "colaboradorNome",
         to_char(f.data AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS data,
         f.justificada, f.motivo
  FROM "Falta" f JOIN "Colaborador" c ON c.id = f."colaboradorId"`;

// Valores de $1 a $4, na ordem usada no INSERT e no UPDATE
const valores = (d: FaltaInput) => [d.colaboradorId, d.data, d.justificada, d.motivo];

// Busca uma falta pela conexão recebida (o pool ou a transação)
async function buscar(banco: Pick<PoolClient, "query">, id: number): Promise<Falta | null> {
  const { rows } = await banco.query<Falta>(`${SELECT} WHERE f.id = $1`, [id]);
  return rows[0] ?? null;
}

// Trava o colaborador e confere admissão, falta repetida e ausência antes de gravar.
// Duas gravações para a mesma pessoa esperam uma pela outra, e a segunda vê a primeira.
// "ignorar" é a própria falta, na edição
async function conferir(client: PoolClient, dados: FaltaInput, ignorar: number | null): Promise<ConferenciaFalta> {
  const colaborador = await client.query<{ admissao: string }>(
    `SELECT to_char("dataAdmissao" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS admissao
     FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
    [dados.colaboradorId],
  );
  const admissao = colaborador.rows[0]?.admissao ?? null;
  if (!admissao) return { admissao, duplicada: false, emAusencia: false };

  const repetida = await client.query(
    `SELECT 1 FROM "Falta"
     WHERE "colaboradorId" = $1 AND id IS DISTINCT FROM $2::int AND data = $3::timestamp AT TIME ZONE 'UTC'
     LIMIT 1`,
    [dados.colaboradorId, ignorar, dados.data],
  );
  // O dia cai dentro de férias ou afastamento?
  const ausencia = await client.query(
    `SELECT 1 FROM "Ausencia"
     WHERE "colaboradorId" = $1
       AND inicio <= $2::timestamp AT TIME ZONE 'UTC' AND fim >= $2::timestamp AT TIME ZONE 'UTC'
     LIMIT 1`,
    [dados.colaboradorId, dados.data],
  );
  return { admissao, duplicada: repetida.rows.length > 0, emAusencia: ausencia.rows.length > 0 };
}

// Os valores vão sempre em $1, $2..., nunca colados no SQL
export class FaltaRepository implements IFaltaRepository {
  async listar({ colaboradorId, justificada }: FiltroFalta): Promise<Falta[]> {
    // Filtro nulo: sem esse filtro
    const { rows } = await pool.query<Falta>(
      `${SELECT}
       WHERE ($1::int IS NULL OR f."colaboradorId" = $1) AND ($2::boolean IS NULL OR f.justificada = $2)
       ORDER BY f.data DESC, c.nome, f.id`,
      [colaboradorId ?? null, justificada ?? null],
    );
    return rows;
  }

  buscarPorId(id: number): Promise<Falta | null> {
    return buscar(pool, id);
  }

  async criar(dados: FaltaInput, usuarioId: number, validar: ValidarFalta): Promise<Falta> {
    return emTransacao(async (client) => {
      validar(await conferir(client, dados, null));

      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "Falta" ("colaboradorId", data, justificada, motivo)
         VALUES ($1, $2::timestamp AT TIME ZONE 'UTC', $3, $4) RETURNING id`,
        valores(dados),
      );
      const id = rows[0]!.id; // o INSERT que não falha sempre devolve a linha
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Falta", entidadeId: id });
      return (await buscar(client, id))!; // acabou de ser criada
    });
  }

  async editar(id: number, dados: FaltaInput, usuarioId: number, validar: ValidarFalta): Promise<Falta | null> {
    return emTransacao(async (client) => {
      // Guarda como estava, para a auditoria, e trava só a linha da falta até o UPDATE
      const atual = await client.query<Falta>(`${SELECT} WHERE f.id = $1 FOR NO KEY UPDATE OF f`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return null; // não existe: nada mudou, então nada a registrar

      validar(await conferir(client, dados, id));

      await client.query(
        `UPDATE "Falta"
         SET "colaboradorId" = $1, data = $2::timestamp AT TIME ZONE 'UTC', justificada = $3, motivo = $4
         WHERE id = $5`,
        [...valores(dados), id],
      );
      await moverAnexos(client, "faltaId", id, anterior.colaboradorId, dados.colaboradorId, usuarioId);
      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "Falta", entidadeId: id, detalhes: { anterior } });
      return (await buscar(client, id))!; // a linha está travada, então ainda existe
    });
  }

  async excluir(id: number, usuarioId: number): Promise<boolean> {
    return emTransacao(async (client) => {
      // Lê antes de apagar, com o nome do colaborador, para guardar na auditoria
      const atual = await client.query<Falta>(`${SELECT} WHERE f.id = $1 FOR UPDATE OF f`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return false;

      await excluirAnexos(client, "faltaId", id, usuarioId); // antes da falta: a chave estrangeira não tem cascata
      await client.query(`DELETE FROM "Falta" WHERE id = $1`, [id]);
      await registrarAuditoria(client, { usuarioId, acao: "EXCLUIR", entidade: "Falta", entidadeId: id, detalhes: { anterior } });
      return true;
    });
  }
}
