import type { PoolClient } from "pg";
import { excluirAnexos, moverAnexos } from "../../../shared/database/anexos.js";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { ExameInput } from "../dto/exame.dto.js";
import type { Exame, IExameRepository } from "../interfaces/exame.interfaces.js";

// As datas saem como texto, lidas em UTC, como no módulo de colaboradores
const SELECT = `
  SELECT e.id, e."colaboradorId", c.nome AS "colaboradorNome", e.tipo,
         to_char(e."dataRealizacao" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "dataRealizacao",
         to_char(e."dataVencimento" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "dataVencimento",
         e.observacao
  FROM "Exame" e JOIN "Colaborador" c ON c.id = e."colaboradorId"`;

// Valores de $1 a $5, na ordem usada no INSERT e no UPDATE
const valores = (d: ExameInput) => [d.colaboradorId, d.tipo, d.dataRealizacao, d.dataVencimento, d.observacao];

// Busca um exame pela conexão recebida (o pool ou a transação)
async function buscar(banco: Pick<PoolClient, "query">, id: number): Promise<Exame | null> {
  const { rows } = await banco.query<Exame>(`${SELECT} WHERE e.id = $1`, [id]);
  return rows[0] ?? null;
}

// Os valores vão sempre em $1, $2... Colaborador inexistente faz o banco
// recusar a chave estrangeira; o service traduz o erro
export class ExameRepository implements IExameRepository {
  async listar(colaboradorId?: number): Promise<Exame[]> {
    // $1 nulo: todos os colaboradores
    const { rows } = await pool.query<Exame>(
      `${SELECT} WHERE ($1::int IS NULL OR e."colaboradorId" = $1)
       ORDER BY c.nome, e."dataRealizacao" DESC NULLS FIRST, e.id`,
      [colaboradorId ?? null],
    );
    return rows;
  }

  buscarPorId(id: number): Promise<Exame | null> {
    return buscar(pool, id);
  }

  async criar(dados: ExameInput, usuarioId: number): Promise<Exame> {
    return emTransacao(async (client) => {
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "Exame" ("colaboradorId", tipo, "dataRealizacao", "dataVencimento", observacao)
         VALUES ($1, $2, $3::timestamp AT TIME ZONE 'UTC', $4::timestamp AT TIME ZONE 'UTC', $5) RETURNING id`,
        valores(dados),
      );
      const id = rows[0]!.id; // o INSERT que não falha sempre devolve a linha
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Exame", entidadeId: id });
      return (await buscar(client, id))!; // acabou de ser criado
    });
  }

  async editar(id: number, dados: ExameInput, usuarioId: number): Promise<Exame | null> {
    return emTransacao(async (client) => {
      // Guarda como estava, para a auditoria, e trava só a linha do exame até o UPDATE
      const atual = await client.query<Exame>(`${SELECT} WHERE e.id = $1 FOR NO KEY UPDATE OF e`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return null; // não existe: nada mudou, então nada a registrar

      await client.query(
        `UPDATE "Exame"
         SET "colaboradorId" = $1, tipo = $2, "dataRealizacao" = $3::timestamp AT TIME ZONE 'UTC',
             "dataVencimento" = $4::timestamp AT TIME ZONE 'UTC', observacao = $5
         WHERE id = $6`,
        [...valores(dados), id],
      );
      await moverAnexos(client, "exameId", id, anterior.colaboradorId, dados.colaboradorId, usuarioId);
      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "Exame", entidadeId: id, detalhes: { anterior } });
      return (await buscar(client, id))!; // a linha está travada, então ainda existe
    });
  }

  async excluir(id: number, usuarioId: number): Promise<boolean> {
    return emTransacao(async (client) => {
      // Lê antes de apagar, com o nome do colaborador, para guardar na auditoria
      const atual = await client.query<Exame>(`${SELECT} WHERE e.id = $1 FOR UPDATE OF e`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return false;

      await excluirAnexos(client, "exameId", id, usuarioId); // antes do exame: a chave estrangeira não tem cascata
      await client.query(`DELETE FROM "Exame" WHERE id = $1`, [id]);
      await registrarAuditoria(client, { usuarioId, acao: "EXCLUIR", entidade: "Exame", entidadeId: id, detalhes: { anterior } });
      return true;
    });
  }
}
