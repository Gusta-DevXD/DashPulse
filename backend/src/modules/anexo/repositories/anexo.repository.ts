import { COLUNAS_ANEXO, excluirAnexos, gravarAnexo, lerAnexo } from "../../../shared/database/anexos.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { Destino } from "../dto/anexo.dto.js";
import type { Anexo, ArquivoAnexo, IAnexoRepository, NovoAnexo, ValidarAnexo, ValidarExclusao } from "../interfaces/anexo.interfaces.js";

type Entidade = Destino["entidade"]; // lista fechada: o texto do SQL nunca vem do cliente

// Acha o colaborador do registro e trava a linha dele: dois envios esperam um pelo outro
// (o limite vale), e a falta ou o exame não é excluído no meio
const TRAVAR: Record<Entidade, string> = {
  Colaborador: `SELECT id AS "colaboradorId" FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
  Falta: `SELECT "colaboradorId" FROM "Falta" WHERE id = $1 FOR NO KEY UPDATE`,
  Exame: `SELECT "colaboradorId" FROM "Exame" WHERE id = $1 FOR NO KEY UPDATE`,
};

// Os anexos de cada registro. Sem falta, exame nem solicitação, é documento do próprio colaborador
const DO_DESTINO: Record<Entidade, string> = {
  Colaborador: `"colaboradorId" = $1 AND "faltaId" IS NULL AND "exameId" IS NULL AND "solicitacaoId" IS NULL`,
  Falta: `"faltaId" = $1`,
  Exame: `"exameId" = $1`,
};

// Na falta aparece também o atestado que a justificou, enviado pela própria pessoa (RF43).
// Ele é um só para todos os dias, então é achado pelas datas, e não conta no limite da falta
const LISTAR: Record<Entidade, string> = {
  ...DO_DESTINO,
  Falta: `"faltaId" = $1 OR "solicitacaoId" IN (
    SELECT s.id FROM "Solicitacao" s JOIN "Falta" f ON f."colaboradorId" = s."colaboradorId"
    WHERE f.id = $1 AND s.status = 'APROVADA' AND s.lancamento = 'FALTAS' AND f.data BETWEEN s.inicio AND s.fim)`,
};

// A coluna que liga o anexo novo ao registro
const REGISTRO: Record<Entidade, (id: number) => { faltaId?: number; exameId?: number }> = {
  Colaborador: () => ({}),
  Falta: (id) => ({ faltaId: id }),
  Exame: (id) => ({ exameId: id }),
};

// Os valores vão sempre em $1, $2..., nunca colados no SQL
export class AnexoRepository implements IAnexoRepository {
  async listar({ entidade, id }: Destino): Promise<Anexo[]> {
    const { rows } = await pool.query<Anexo>(
      `SELECT ${COLUNAS_ANEXO} FROM "Anexo" WHERE ${LISTAR[entidade]} ORDER BY "enviadoEm" DESC, id DESC`,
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
      validar({ colaboradorId: dono.rows[0]?.colaboradorId ?? null, quantidade: total.rows[0]!.quantidade });

      const { colaboradorId } = dono.rows[0]!; // o validar já recusou o registro que não existe
      return gravarAnexo(client, { colaboradorId, ...REGISTRO[destino.entidade](destino.id) }, anexo, usuarioId);
    });
  }

  baixar(id: number, usuarioId: number): Promise<ArquivoAnexo | null> {
    return lerAnexo(id, usuarioId);
  }

  async excluir(id: number, usuarioId: number, validar: ValidarExclusao): Promise<boolean> {
    return emTransacao(async (client) => {
      const { rows } = await client.query<Pick<Anexo, "solicitacaoId">>(`SELECT "solicitacaoId" FROM "Anexo" WHERE id = $1 FOR UPDATE`, [id]);
      if (!rows[0]) return false;
      validar(rows[0]);
      return (await excluirAnexos(client, "id", id, usuarioId)) > 0;
    });
  }
}
