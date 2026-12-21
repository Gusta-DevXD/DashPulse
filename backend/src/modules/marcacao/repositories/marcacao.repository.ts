import type { PoolClient } from "pg";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { EdicaoMarcacaoInput, FiltroMarcacao, MarcacaoInput } from "../dto/marcacao.dto.js";
import type { ConferenciaMarcacao, IMarcacaoRepository, Marcacao, ValidarMarcacao } from "../interfaces/marcacao.interfaces.js";

// A data sai como texto, lida em UTC, como nos outros módulos
const SELECT = `
  SELECT m.id, m."colaboradorId", c.nome AS "colaboradorNome",
         to_char(m.data AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS data, m.hora, m.origem
  FROM "Marcacao" m JOIN "Colaborador" c ON c.id = m."colaboradorId"`;

// Busca uma marcação pela conexão recebida (o pool ou a transação)
async function buscar(banco: Pick<PoolClient, "query">, id: number): Promise<Marcacao | null> {
  const { rows } = await banco.query<Marcacao>(`${SELECT} WHERE m.id = $1`, [id]);
  return rows[0] ?? null;
}

// Trava o colaborador e confere admissão e batida repetida antes de gravar.
// Duas gravações para a mesma pessoa esperam uma pela outra, e a segunda vê a primeira.
// "ignorar" é a própria marcação, na edição
async function conferir(
  client: PoolClient,
  colaboradorId: number,
  data: string,
  hora: string,
  ignorar: number | null,
): Promise<ConferenciaMarcacao> {
  const colaborador = await client.query<{ admissao: string }>(
    `SELECT to_char("dataAdmissao" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS admissao
     FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
    [colaboradorId],
  );
  const admissao = colaborador.rows[0]?.admissao ?? null;
  if (!admissao) return { admissao, duplicada: false };

  const repetida = await client.query(
    `SELECT 1 FROM "Marcacao"
     WHERE "colaboradorId" = $1 AND id IS DISTINCT FROM $2::int
       AND data = $3::timestamp AT TIME ZONE 'UTC' AND hora = $4
     LIMIT 1`,
    [colaboradorId, ignorar, data, hora],
  );
  return { admissao, duplicada: repetida.rows.length > 0 };
}

// Os valores vão sempre em $1, $2..., nunca colados no SQL
export class MarcacaoRepository implements IMarcacaoRepository {
  async listar({ colaboradorId, de, ate }: FiltroMarcacao): Promise<Marcacao[]> {
    const { rows } = await pool.query<Marcacao>(
      `${SELECT}
       WHERE m."colaboradorId" = $1
         AND m.data >= ($2::timestamp AT TIME ZONE 'UTC') AND m.data <= ($3::timestamp AT TIME ZONE 'UTC')
       ORDER BY m.data, m.hora, m.id`,
      [colaboradorId, de, ate],
    );
    return rows;
  }

  buscarPorId(id: number): Promise<Marcacao | null> {
    return buscar(pool, id);
  }

  async criar(dados: MarcacaoInput, usuarioId: number, validar: ValidarMarcacao): Promise<Marcacao> {
    return emTransacao(async (client) => {
      validar(await conferir(client, dados.colaboradorId, dados.data, dados.hora, null));

      // A origem é MANUAL por padrão do banco: lançada pelo RH
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "Marcacao" ("colaboradorId", data, hora)
         VALUES ($1, $2::timestamp AT TIME ZONE 'UTC', $3) RETURNING id`,
        [dados.colaboradorId, dados.data, dados.hora],
      );
      const id = rows[0]!.id; // o INSERT que não falha sempre devolve a linha
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Marcacao", entidadeId: id });
      return (await buscar(client, id))!; // acabou de ser criada
    });
  }

  async editar(id: number, dados: EdicaoMarcacaoInput, usuarioId: number, validar: ValidarMarcacao): Promise<Marcacao | null> {
    return emTransacao(async (client) => {
      // Guarda como estava, para a auditoria, e trava só a linha da marcação até o UPDATE
      const atual = await client.query<Marcacao>(`${SELECT} WHERE m.id = $1 FOR NO KEY UPDATE OF m`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return null; // não existe: nada mudou, então nada a registrar

      validar(await conferir(client, anterior.colaboradorId, dados.data, dados.hora, id));

      await client.query(`UPDATE "Marcacao" SET data = $1::timestamp AT TIME ZONE 'UTC', hora = $2 WHERE id = $3`, [
        dados.data,
        dados.hora,
        id,
      ]);
      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "Marcacao", entidadeId: id, detalhes: { anterior } });
      return (await buscar(client, id))!; // a linha está travada, então ainda existe
    });
  }

  async excluir(id: number, usuarioId: number): Promise<boolean> {
    return emTransacao(async (client) => {
      // Lê antes de apagar, com o nome do colaborador, para guardar na auditoria
      const atual = await client.query<Marcacao>(`${SELECT} WHERE m.id = $1 FOR UPDATE OF m`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return false;

      await client.query(`DELETE FROM "Marcacao" WHERE id = $1`, [id]);
      await registrarAuditoria(client, { usuarioId, acao: "EXCLUIR", entidade: "Marcacao", entidadeId: id, detalhes: { anterior } });
      return true;
    });
  }
}
