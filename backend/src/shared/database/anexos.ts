import type { PoolClient } from "pg";
import type { Anexo, ArquivoAnexo, NovoAnexo } from "../../modules/anexo/interfaces/anexo.interfaces.js";
import { registrarAuditoria } from "./auditoria.js";
import { pool } from "./pool.js";

// Tudo, menos o conteúdo: usado nas listas e na auditoria
export const COLUNAS_ANEXO = `id, "colaboradorId", "faltaId", "exameId", "solicitacaoId", tipo, "nomeArquivo", formato, tamanho, hash, "enviadoPorId", "enviadoEm"`;

// A coluna que liga o anexo ao registro. Lista fechada: vai dentro do SQL
type Dono = "faltaId" | "exameId" | "solicitacaoId";

// As funções que alteram recebem o client da transação que grava, exclui ou edita o registro:
// ou tudo é salvo, ou nada

// De quem é o anexo. Sem falta, exame nem solicitação, é documento do próprio colaborador
type DonoDoAnexo = { colaboradorId: number } & { [coluna in Dono]?: number };

// Grava o arquivo já conferido e registra na auditoria, sem o conteúdo
export async function gravarAnexo(client: PoolClient, dono: DonoDoAnexo, anexo: NovoAnexo, usuarioId: number): Promise<Anexo> {
  const { rows } = await client.query<Anexo>(
    `INSERT INTO "Anexo" ("colaboradorId", "faltaId", "exameId", "solicitacaoId", tipo, "nomeArquivo", formato, tamanho, hash, conteudo, "enviadoPorId")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING ${COLUNAS_ANEXO}`,
    [
      dono.colaboradorId, dono.faltaId ?? null, dono.exameId ?? null, dono.solicitacaoId ?? null,
      anexo.tipo, anexo.nomeArquivo, anexo.formato, anexo.tamanho, anexo.hash, anexo.conteudo, usuarioId,
    ],
  );
  const criado = rows[0]!; // o INSERT que não falha sempre devolve a linha
  const { nomeArquivo, tipo, tamanho, hash } = criado;
  await registrarAuditoria(client, {
    usuarioId, acao: "CRIAR", entidade: "Anexo", entidadeId: criado.id, detalhes: { nomeArquivo, tipo, tamanho, hash },
  });
  return criado;
}

// Lê o arquivo para o download. null = não existe
export async function lerAnexo(id: number, usuarioId: number): Promise<ArquivoAnexo | null> {
  const { rows } = await pool.query<ArquivoAnexo>(`SELECT "nomeArquivo", formato, conteudo FROM "Anexo" WHERE id = $1`, [id]);
  const arquivo = rows[0];
  if (!arquivo) return null;
  // Quem abriu um dado de saúde fica registrado (LGPD). Se a auditoria falhar, o arquivo não sai
  await registrarAuditoria(pool, { usuarioId, acao: "BAIXAR", entidade: "Anexo", entidadeId: id });
  return arquivo;
}

// Tira os anexos da tela e guarda os arquivos em AnexoExcluido, registrando cada um.
// Roda antes de excluir a falta ou o exame, ou no cancelamento da solicitação; com "id", é um anexo só. Devolve quantos saíram
export async function excluirAnexos(client: PoolClient, coluna: Dono | "id", valor: number, usuarioId: number): Promise<number> {
  const { rows } = await client.query<{ id: number }>(
    `WITH excluido AS (DELETE FROM "Anexo" WHERE "${coluna}" = $1 RETURNING *)
     INSERT INTO "AnexoExcluido" (${COLUNAS_ANEXO}, conteudo, "excluidoPorId")
     SELECT ${COLUNAS_ANEXO}, conteudo, $2 FROM excluido
     RETURNING ${COLUNAS_ANEXO}`,
    [valor, usuarioId],
  );
  for (const anterior of rows) {
    await registrarAuditoria(client, {
      usuarioId, acao: "EXCLUIR", entidade: "Anexo", entidadeId: anterior.id, detalhes: { anterior },
    });
  }
  return rows.length;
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
