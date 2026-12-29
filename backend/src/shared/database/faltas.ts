// Faltas gravadas pela aprovação de um atestado. Quem chama abre a transação
import type { PoolClient } from "pg";
import type { Falta } from "../../modules/falta/interfaces/falta.interfaces.js";
import { excluirAnexos } from "./anexos.js";
import { registrarAuditoria } from "./auditoria.js";

// A data sai como texto, lida em UTC, como nos outros módulos
export const SELECT_FALTA = `
  SELECT f.id, f."colaboradorId", c.nome AS "colaboradorNome",
         to_char(f.data AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS data,
         f.justificada, f.motivo
  FROM "Falta" f JOIN "Colaborador" c ON c.id = f."colaboradorId"`;

interface Periodo {
  colaboradorId: number;
  inicio: string; // AAAA-MM-DD
  fim: string;
}
type Detalhes = Record<string, unknown>; // de onde veio a mudança, para a auditoria

// Lê e trava as faltas do período, com o colaborador, sempre na mesma ordem.
// Use antes de travar só o colaborador: a edição de uma falta também começa por ela
export async function travarFaltas(client: PoolClient, { colaboradorId, inicio, fim }: Periodo): Promise<Falta[]> {
  const { rows } = await client.query<Falta>(
    `${SELECT_FALTA}
     WHERE f."colaboradorId" = $1
       AND f.data >= $2::timestamp AT TIME ZONE 'UTC' AND f.data <= $3::timestamp AT TIME ZONE 'UTC'
     ORDER BY f.id FOR UPDATE OF f`,
    [colaboradorId, inicio, fim],
  );
  return rows;
}

// As faltas que já existem passam a justificadas, com o motivo que tinham. Os outros dias viram falta nova
export async function justificarFaltas(
  client: PoolClient, periodo: Periodo, dias: string[], motivo: string, usuarioId: number, detalhes: Detalhes,
): Promise<void> {
  const existentes = await travarFaltas(client, periodo);
  for (const anterior of existentes) {
    if (anterior.justificada) continue; // nada muda
    await client.query(`UPDATE "Falta" SET justificada = true, motivo = COALESCE(motivo, $2) WHERE id = $1`, [anterior.id, motivo]);
    await registrarAuditoria(client, {
      usuarioId, acao: "EDITAR", entidade: "Falta", entidadeId: anterior.id, detalhes: { anterior, ...detalhes },
    });
  }

  const ocupados = new Set(existentes.map((f) => f.data));
  for (const data of dias.filter((d) => !ocupados.has(d))) {
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO "Falta" ("colaboradorId", data, justificada, motivo)
       VALUES ($1, $2::timestamp AT TIME ZONE 'UTC', true, $3) RETURNING id`,
      [periodo.colaboradorId, data, motivo],
    );
    await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Falta", entidadeId: rows[0]!.id, detalhes });
  }
}

// O período vira afastamento: quem está afastado não falta. A auditoria guarda cada falta como era
export async function retirarFaltas(client: PoolClient, periodo: Periodo, usuarioId: number, detalhes: Detalhes): Promise<void> {
  for (const anterior of await travarFaltas(client, periodo)) {
    await excluirAnexos(client, "faltaId", anterior.id, usuarioId); // antes da falta: a chave estrangeira não tem cascata
    await client.query(`DELETE FROM "Falta" WHERE id = $1`, [anterior.id]);
    await registrarAuditoria(client, {
      usuarioId, acao: "EXCLUIR", entidade: "Falta", entidadeId: anterior.id, detalhes: { anterior, ...detalhes },
    });
  }
}
