import type { PoolClient } from "pg";
import { conferirAusencia, lancarAusencia } from "../../../shared/database/ausencias.js";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { AusenciaInput } from "../dto/ausencia.dto.js";
import type { Ausencia, FiltroAusencia, IAusenciaRepository, ValidarAusencia } from "../interfaces/ausencia.interfaces.js";

// As datas saem como texto, lidas em UTC, como no módulo de colaboradores
const SELECT = `
  SELECT a.id, a."colaboradorId", c.nome AS "colaboradorNome", a.tipo,
         to_char(a.inicio AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS inicio,
         to_char(a.fim AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS fim,
         a.motivo
  FROM "Ausencia" a JOIN "Colaborador" c ON c.id = a."colaboradorId"`;

// Busca uma ausência pela conexão recebida (o pool ou a transação)
async function buscar(banco: Pick<PoolClient, "query">, id: number): Promise<Ausencia | null> {
  const { rows } = await banco.query<Ausencia>(`${SELECT} WHERE a.id = $1`, [id]);
  return rows[0] ?? null;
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
      validar(await conferirAusencia(client, dados, null));
      const id = await lancarAusencia(client, dados, usuarioId);
      return (await buscar(client, id))!; // acabou de ser criada
    });
  }

  async editar(id: number, dados: AusenciaInput, usuarioId: number, validar: ValidarAusencia): Promise<Ausencia | null> {
    return emTransacao(async (client) => {
      // Guarda como estava, para a auditoria, e trava só a linha da ausência até o UPDATE
      const atual = await client.query<Ausencia>(`${SELECT} WHERE a.id = $1 FOR NO KEY UPDATE OF a`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return null; // não existe: nada mudou, então nada a registrar

      validar(await conferirAusencia(client, dados, id));

      await client.query(
        `UPDATE "Ausencia"
         SET "colaboradorId" = $1, tipo = $2, inicio = $3::timestamp AT TIME ZONE 'UTC',
             fim = $4::timestamp AT TIME ZONE 'UTC', motivo = $5
         WHERE id = $6`,
        [dados.colaboradorId, dados.tipo, dados.inicio, dados.fim, dados.motivo, id],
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
