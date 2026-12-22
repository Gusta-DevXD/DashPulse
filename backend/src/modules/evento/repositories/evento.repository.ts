import type { PoolClient } from "pg";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { EventoInput } from "../dto/evento.dto.js";
import type {
  Evento, IEventoRepository, Pessoa, ValidarConvidados, ValidarDono,
} from "../interfaces/evento.interfaces.js";

// A data sai como texto, lida em UTC, como nos outros módulos.
// Quem criou e os convidados vêm prontos em JSON, com o nome do colaborador ou o e-mail
const SELECT = `
  SELECT e.id, e.titulo, to_char(e.data AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS data,
         e."horaInicio", e."horaFim", e.local, e.descricao,
         json_build_object('id', cu.id, 'nome', COALESCE(cc.nome, cu.email)) AS "criadoPor",
         COALESCE((
           SELECT json_agg(json_build_object('id', u.id, 'nome', COALESCE(c.nome, u.email))
                           ORDER BY COALESCE(c.nome, u.email), u.id)
           FROM "EventoParticipante" p
           JOIN "Usuario" u ON u.id = p."usuarioId"
           LEFT JOIN "Colaborador" c ON c."usuarioId" = u.id
           WHERE p."eventoId" = e.id
         ), '[]') AS participantes
  FROM "Evento" e
  JOIN "Usuario" cu ON cu.id = e."criadoPorId"
  LEFT JOIN "Colaborador" cc ON cc."usuarioId" = cu.id`;

// Valores de $1 a $6, na ordem usada no INSERT e no UPDATE
const valores = (d: EventoInput) => [d.titulo, d.data, d.horaInicio, d.horaFim, d.local, d.descricao];

// Busca uma reunião pela conexão recebida (o pool ou a transação)
async function buscar(banco: Pick<PoolClient, "query">, id: number): Promise<Evento | null> {
  const { rows } = await banco.query<Evento>(`${SELECT} WHERE e.id = $1`, [id]);
  return rows[0] ?? null;
}

// Devolve os convidados que não são usuários ativos
async function convidadosInvalidos(client: PoolClient, ids: number[]): Promise<number[]> {
  const { rows } = await client.query<{ id: number }>(
    `SELECT id FROM "Usuario" WHERE id = ANY($1::int[]) AND ativo`,
    [ids],
  );
  const ativos = new Set(rows.map((r) => r.id));
  return ids.filter((id) => !ativos.has(id));
}

// Troca a lista inteira: apaga os convites antigos e grava os novos
async function gravarConvidados(client: PoolClient, eventoId: number, ids: number[]): Promise<void> {
  await client.query(`DELETE FROM "EventoParticipante" WHERE "eventoId" = $1`, [eventoId]);
  await client.query(
    `INSERT INTO "EventoParticipante" ("eventoId", "usuarioId") SELECT $1, unnest($2::int[])`,
    [eventoId, ids],
  );
}

// Trava a reunião até o fim da transação e devolve como ela estava (null = não existe)
async function travar(client: PoolClient, id: number): Promise<Evento | null> {
  const { rows } = await client.query(`SELECT 1 FROM "Evento" WHERE id = $1 FOR UPDATE`, [id]);
  return rows.length > 0 ? buscar(client, id) : null;
}

// Os valores vão sempre em $1, $2..., nunca colados no SQL
export class EventoRepository implements IEventoRepository {
  async listar(de: string, ate: string): Promise<Evento[]> {
    const { rows } = await pool.query<Evento>(
      `${SELECT}
       WHERE e.data >= $1::timestamp AT TIME ZONE 'UTC' AND e.data <= $2::timestamp AT TIME ZONE 'UTC'
       ORDER BY e.data, e."horaInicio", e.id`,
      [de, ate],
    );
    return rows;
  }

  async listarConvidaveis(): Promise<Pessoa[]> {
    const { rows } = await pool.query<Pessoa>(
      `SELECT u.id, COALESCE(c.nome, u.email) AS nome
       FROM "Usuario" u LEFT JOIN "Colaborador" c ON c."usuarioId" = u.id
       WHERE u.ativo ORDER BY nome, u.id`,
    );
    return rows;
  }

  buscarPorId(id: number): Promise<Evento | null> {
    return buscar(pool, id);
  }

  async criar(dados: EventoInput, usuarioId: number, validarConvidados: ValidarConvidados): Promise<Evento> {
    return emTransacao(async (client) => {
      validarConvidados(await convidadosInvalidos(client, dados.participantes));

      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "Evento" (titulo, data, "horaInicio", "horaFim", local, descricao, "criadoPorId")
         VALUES ($1, $2::timestamp AT TIME ZONE 'UTC', $3, $4, $5, $6, $7) RETURNING id`,
        [...valores(dados), usuarioId],
      );
      const id = rows[0]!.id; // o INSERT que não falha sempre devolve a linha
      await gravarConvidados(client, id, dados.participantes);
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Evento", entidadeId: id });
      return (await buscar(client, id))!; // acabou de ser criada
    });
  }

  async editar(
    id: number, dados: EventoInput, usuarioId: number, validarDono: ValidarDono, validarConvidados: ValidarConvidados,
  ): Promise<Evento | null> {
    return emTransacao(async (client) => {
      // Guarda como estava, com os convidados, para a auditoria
      const anterior = await travar(client, id);
      if (!anterior) return null; // não existe: nada mudou, então nada a registrar

      validarDono(anterior.criadoPor.id);
      validarConvidados(await convidadosInvalidos(client, dados.participantes));

      await client.query(
        `UPDATE "Evento"
         SET titulo = $1, data = $2::timestamp AT TIME ZONE 'UTC', "horaInicio" = $3, "horaFim" = $4,
             local = $5, descricao = $6
         WHERE id = $7`,
        [...valores(dados), id],
      );
      await gravarConvidados(client, id, dados.participantes);
      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "Evento", entidadeId: id, detalhes: { anterior } });
      return (await buscar(client, id))!; // a linha está travada, então ainda existe
    });
  }

  async excluir(id: number, usuarioId: number, validarDono: ValidarDono): Promise<boolean> {
    return emTransacao(async (client) => {
      const anterior = await travar(client, id);
      if (!anterior) return false;

      validarDono(anterior.criadoPor.id);
      // Os convites saem junto (onDelete: Cascade)
      await client.query(`DELETE FROM "Evento" WHERE id = $1`, [id]);
      await registrarAuditoria(client, { usuarioId, acao: "EXCLUIR", entidade: "Evento", entidadeId: id, detalhes: { anterior } });
      return true;
    });
  }
}
