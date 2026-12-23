import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { Destino } from "../dto/anexo.dto.js";
import type { Anexo, ArquivoAnexo, IAnexoRepository, NovoAnexo, ValidarAnexo } from "../interfaces/anexo.interfaces.js";

// Tudo, menos o conteúdo: as listas não carregam os arquivos
const COLUNAS = `id, "colaboradorId", "faltaId", "exameId", tipo, "nomeArquivo", formato, tamanho, hash, "enviadoPorId", "enviadoEm"`;

type Entidade = Destino["entidade"]; // lista fechada: o texto do SQL nunca vem do cliente

// Acha o colaborador do registro e trava a linha dele: dois envios esperam um pelo outro
// (o limite vale), e a falta ou o exame não é excluído no meio
const TRAVAR: Record<Entidade, string> = {
  Colaborador: `SELECT id AS "colaboradorId" FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
  Falta: `SELECT "colaboradorId" FROM "Falta" WHERE id = $1 FOR NO KEY UPDATE`,
  Exame: `SELECT "colaboradorId" FROM "Exame" WHERE id = $1 FOR NO KEY UPDATE`,
};

// Os anexos de cada registro. Sem falta nem exame, é documento do próprio colaborador
const DO_DESTINO: Record<Entidade, string> = {
  Colaborador: `"colaboradorId" = $1 AND "faltaId" IS NULL AND "exameId" IS NULL`,
  Falta: `"faltaId" = $1`,
  Exame: `"exameId" = $1`,
};

// Os valores vão sempre em $1, $2..., nunca colados no SQL
export class AnexoRepository implements IAnexoRepository {
  async listar({ entidade, id }: Destino): Promise<Anexo[]> {
    const { rows } = await pool.query<Anexo>(
      `SELECT ${COLUNAS} FROM "Anexo" WHERE ${DO_DESTINO[entidade]} ORDER BY "enviadoEm" DESC, id DESC`,
      [id],
    );
    return rows;
  }

  async criar(destino: Destino, anexo: NovoAnexo, usuarioId: number, validar: ValidarAnexo): Promise<Anexo> {
    return emTransacao(async (client) => {
      const dono = await client.query<{ colaboradorId: number }>(TRAVAR[destino.entidade], [destino.id]);
      const total = await client.query<{ quantidade: number }>(
        `SELECT count(*)::int AS quantidade FROM "Anexo" WHERE ${DO_DESTINO[destino.entidade]}`,
        [destino.id],
      );
      const colaboradorId = dono.rows[0]?.colaboradorId ?? null;
      validar({ colaboradorId, quantidade: total.rows[0]!.quantidade });

      const { rows } = await client.query<Anexo>(
        `INSERT INTO "Anexo" ("colaboradorId", "faltaId", "exameId", tipo, "nomeArquivo", formato, tamanho, hash, conteudo, "enviadoPorId")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING ${COLUNAS}`,
        [
          colaboradorId,
          destino.entidade === "Falta" ? destino.id : null,
          destino.entidade === "Exame" ? destino.id : null,
          anexo.tipo, anexo.nomeArquivo, anexo.formato, anexo.tamanho, anexo.hash, anexo.conteudo, usuarioId,
        ],
      );
      const criado = rows[0]!; // o INSERT que não falha sempre devolve a linha
      const { nomeArquivo, tipo, tamanho, hash } = criado;
      await registrarAuditoria(client, {
        usuarioId, acao: "CRIAR", entidade: "Anexo", entidadeId: criado.id, detalhes: { nomeArquivo, tipo, tamanho, hash },
      });
      return criado;
    });
  }

  async baixar(id: number, usuarioId: number): Promise<ArquivoAnexo | null> {
    const { rows } = await pool.query<ArquivoAnexo>(`SELECT "nomeArquivo", formato, conteudo FROM "Anexo" WHERE id = $1`, [id]);
    const arquivo = rows[0];
    if (!arquivo) return null;
    // Quem abriu um dado de saúde fica registrado (LGPD). Se a auditoria falhar, o arquivo não sai
    await registrarAuditoria(pool, { usuarioId, acao: "BAIXAR", entidade: "Anexo", entidadeId: id });
    return arquivo;
  }

  async excluir(id: number, usuarioId: number): Promise<boolean> {
    return emTransacao(async (client) => {
      const { rows } = await client.query<Anexo>(`DELETE FROM "Anexo" WHERE id = $1 RETURNING ${COLUNAS}`, [id]);
      const anterior = rows[0];
      if (!anterior) return false;
      await registrarAuditoria(client, { usuarioId, acao: "EXCLUIR", entidade: "Anexo", entidadeId: id, detalhes: { anterior } });
      return true;
    });
  }
}
