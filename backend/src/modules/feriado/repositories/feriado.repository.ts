import type { PoolClient } from "pg";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { FeriadoInput } from "../dto/feriado.dto.js";
import type { Feriado, IFeriadoRepository } from "../interfaces/feriado.interfaces.js";

// A data sai como texto, lida em UTC, como nos outros módulos
const SELECT = `SELECT id, to_char(data AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS data, nome FROM "Feriado"`;

// Busca um feriado pela conexão recebida (o pool ou a transação)
async function buscar(banco: Pick<PoolClient, "query">, id: number): Promise<Feriado | null> {
  const { rows } = await banco.query<Feriado>(`${SELECT} WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

// Os valores vão sempre em $1, $2..., nunca colados no SQL.
// Data repetida sobe como erro do banco (UNIQUE) para o service traduzir
export class FeriadoRepository implements IFeriadoRepository {
  async listar(ano?: number): Promise<Feriado[]> {
    // Ano nulo: sem esse filtro
    const { rows } = await pool.query<Feriado>(
      `${SELECT} WHERE $1::int IS NULL OR EXTRACT(YEAR FROM data) = $1 ORDER BY data`,
      [ano ?? null],
    );
    return rows;
  }

  buscarPorId(id: number): Promise<Feriado | null> {
    return buscar(pool, id);
  }

  async criar(dados: FeriadoInput, usuarioId: number): Promise<Feriado> {
    return emTransacao(async (client) => {
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "Feriado" (data, nome) VALUES ($1::timestamp AT TIME ZONE 'UTC', $2) RETURNING id`,
        [dados.data, dados.nome],
      );
      const id = rows[0]!; // o INSERT que não falha sempre devolve a linha
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Feriado", entidadeId: id.id });
      return (await buscar(client, id.id))!; // acabou de ser criado
    });
  }

  async editar(id: number, dados: FeriadoInput, usuarioId: number): Promise<Feriado | null> {
    return emTransacao(async (client) => {
      // Guarda como estava, para a auditoria, e trava a linha até o UPDATE
      const atual = await client.query<Feriado>(`${SELECT} WHERE id = $1 FOR NO KEY UPDATE`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return null; // não existe: nada mudou, então nada a registrar

      await client.query(`UPDATE "Feriado" SET data = $1::timestamp AT TIME ZONE 'UTC', nome = $2 WHERE id = $3`, [
        dados.data,
        dados.nome,
        id,
      ]);
      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "Feriado", entidadeId: id, detalhes: { anterior } });
      return (await buscar(client, id))!; // a linha está travada, então ainda existe
    });
  }

  async excluir(id: number, usuarioId: number): Promise<boolean> {
    return emTransacao(async (client) => {
      const atual = await client.query<Feriado>(`${SELECT} WHERE id = $1 FOR UPDATE`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return false;

      await client.query(`DELETE FROM "Feriado" WHERE id = $1`, [id]);
      await registrarAuditoria(client, { usuarioId, acao: "EXCLUIR", entidade: "Feriado", entidadeId: id, detalhes: { anterior } });
      return true;
    });
  }
}
