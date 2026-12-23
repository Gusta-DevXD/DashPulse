import type { PoolClient } from "pg";
import { registrarAuditoria } from "./auditoria.js";

// Tudo, menos o conteúdo: usado nas listas e na auditoria
export const COLUNAS_ANEXO = `id, "colaboradorId", "faltaId", "exameId", tipo, "nomeArquivo", formato, tamanho, hash, "enviadoPorId", "enviadoEm"`;

// A coluna que liga o anexo à falta ou ao exame. Lista fechada: vai dentro do SQL
type Dono = "faltaId" | "exameId";

// As duas funções recebem o client da transação que exclui ou edita o registro:
// ou tudo é salvo, ou nada

// Apaga os anexos antes da falta ou do exame, registrando cada um
export async function excluirAnexos(client: PoolClient, dono: Dono, id: number, usuarioId: number): Promise<void> {
  const { rows } = await client.query<{ id: number }>(
    `DELETE FROM "Anexo" WHERE "${dono}" = $1 RETURNING ${COLUNAS_ANEXO}`,
    [id],
  );
  for (const anterior of rows) {
    await registrarAuditoria(client, {
      usuarioId, acao: "EXCLUIR", entidade: "Anexo", entidadeId: anterior.id, detalhes: { anterior },
    });
  }
}

// A edição trocou o colaborador: os anexos acompanham, senão ficariam com a pessoa errada
export async function moverAnexos(
  client: PoolClient, dono: Dono, id: number, de: number, para: number, usuarioId: number,
): Promise<void> {
  if (de === para) return;
  const { rows } = await client.query<{ id: number }>(
    `UPDATE "Anexo" SET "colaboradorId" = $1 WHERE "${dono}" = $2 RETURNING id`,
    [para, id],
  );
  for (const anexo of rows) {
    await registrarAuditoria(client, {
      usuarioId, acao: "EDITAR", entidade: "Anexo", entidadeId: anexo.id, detalhes: { anterior: { colaboradorId: de } },
    });
  }
}
