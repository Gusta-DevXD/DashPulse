import type { PoolClient } from "pg";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { HorarioInput } from "../dto/horario.dto.js";
import type { Horario, IHorarioRepository } from "../interfaces/horario.interfaces.js";

// As sete jornadas e a contagem de colaboradores ligados ao horário
const SELECT = `
  SELECT h.id, h.nome, h.domingo, h.segunda, h.terca, h.quarta, h.quinta, h.sexta, h.sabado,
         (SELECT count(*)::int FROM "Colaborador" c WHERE c."horarioId" = h.id) AS "emUso"
  FROM "Horario" h`;

// Valores de $1 a $8, na ordem usada no INSERT e no UPDATE
const valores = (d: HorarioInput) => [d.nome, d.domingo, d.segunda, d.terca, d.quarta, d.quinta, d.sexta, d.sabado];

// Busca um horário pela conexão recebida (o pool ou a transação)
async function buscar(banco: Pick<PoolClient, "query">, id: number): Promise<Horario | null> {
  const { rows } = await banco.query<Horario>(`${SELECT} WHERE h.id = $1`, [id]);
  return rows[0] ?? null;
}

// Os valores vão sempre em $1, $2..., nunca colados no SQL.
// Nome repetido e horário em uso sobem como erro do banco para o service traduzir
export class HorarioRepository implements IHorarioRepository {
  async listar(): Promise<Horario[]> {
    const { rows } = await pool.query<Horario>(`${SELECT} ORDER BY h.nome`);
    return rows;
  }

  buscarPorId(id: number): Promise<Horario | null> {
    return buscar(pool, id);
  }

  async criar(dados: HorarioInput, usuarioId: number): Promise<Horario> {
    return emTransacao(async (client) => {
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "Horario" (nome, domingo, segunda, terca, quarta, quinta, sexta, sabado)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        valores(dados),
      );
      const id = rows[0]!.id; // o INSERT que não falha sempre devolve a linha
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Horario", entidadeId: id });
      return (await buscar(client, id))!; // acabou de ser criado
    });
  }

  async editar(id: number, dados: HorarioInput, usuarioId: number): Promise<Horario | null> {
    return emTransacao(async (client) => {
      // Guarda como estava, para a auditoria, e trava só a linha do horário até o UPDATE
      const atual = await client.query<Horario>(`${SELECT} WHERE h.id = $1 FOR NO KEY UPDATE OF h`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return null; // não existe: nada mudou, então nada a registrar

      await client.query(
        `UPDATE "Horario"
         SET nome = $1, domingo = $2, segunda = $3, terca = $4, quarta = $5, quinta = $6, sexta = $7, sabado = $8
         WHERE id = $9`,
        [...valores(dados), id],
      );
      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "Horario", entidadeId: id, detalhes: { anterior } });
      return (await buscar(client, id))!; // a linha está travada, então ainda existe
    });
  }

  async excluir(id: number, usuarioId: number): Promise<boolean> {
    return emTransacao(async (client) => {
      const atual = await client.query<Horario>(`${SELECT} WHERE h.id = $1 FOR UPDATE OF h`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return false;

      // Se algum colaborador usar o horário, a chave estrangeira recusa o DELETE
      await client.query(`DELETE FROM "Horario" WHERE id = $1`, [id]);
      await registrarAuditoria(client, { usuarioId, acao: "EXCLUIR", entidade: "Horario", entidadeId: id, detalhes: { anterior } });
      return true;
    });
  }

  async vincular(colaboradorId: number, horarioId: number | null, usuarioId: number): Promise<boolean> {
    return emTransacao(async (client) => {
      // Trava só o colaborador e guarda o horário de antes, para a auditoria
      const atual = await client.query<{ horarioId: number | null }>(
        `SELECT "horarioId" FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
        [colaboradorId],
      );
      const anterior = atual.rows[0];
      if (!anterior) return false;

      // Se o horário não existir, a chave estrangeira recusa e o erro sobe
      await client.query(`UPDATE "Colaborador" SET "horarioId" = $1 WHERE id = $2`, [horarioId, colaboradorId]);
      await registrarAuditoria(client, {
        usuarioId,
        acao: "EDITAR",
        entidade: "Colaborador",
        entidadeId: colaboradorId,
        detalhes: { anterior: { horarioId: anterior.horarioId }, horarioId },
      });
      return true;
    });
  }
}
