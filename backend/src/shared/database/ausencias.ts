// Gravação de férias e afastamentos usada por mais de um módulo. Quem chama abre a transação
import type { PoolClient } from "pg";
import type { ConferenciaAusencia } from "../regras/ausencias.js";
import { registrarAuditoria } from "./auditoria.js";

interface Periodo {
  colaboradorId: number;
  inicio: string; // AAAA-MM-DD
  fim: string;
}

// Trava o colaborador e confere admissão, sobreposição e faltas antes de gravar.
// Duas gravações para a mesma pessoa esperam uma pela outra, e a segunda vê a primeira.
// "ignorar" é a própria ausência, na edição
export async function conferirAusencia(client: PoolClient, dados: Periodo, ignorar: number | null): Promise<ConferenciaAusencia> {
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

// Grava a ausência já conferida, com o registro na auditoria, e devolve o id
export async function lancarAusencia(
  client: PoolClient,
  dados: Periodo & { tipo: "FERIAS" | "AFASTAMENTO"; motivo: string | null },
  usuarioId: number,
  detalhes?: Record<string, unknown>,
): Promise<number> {
  const { rows } = await client.query<{ id: number }>(
    `INSERT INTO "Ausencia" ("colaboradorId", tipo, inicio, fim, motivo)
     VALUES ($1, $2, $3::timestamp AT TIME ZONE 'UTC', $4::timestamp AT TIME ZONE 'UTC', $5) RETURNING id`,
    [dados.colaboradorId, dados.tipo, dados.inicio, dados.fim, dados.motivo],
  );
  const id = rows[0]!.id; // o INSERT que não falha sempre devolve a linha
  await registrarAuditoria(client, {
    usuarioId, acao: "CRIAR", entidade: "Ausencia", entidadeId: id, ...(detalhes ? { detalhes } : {}),
  });
  return id;
}
