import type { PoolClient } from "pg";
import { conferirAusencia, lancarAusencia } from "../../../shared/database/ausencias.js";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { PedidoInput, RespostaInput } from "../dto/solicitacao.dto.js";
import type {
  ISolicitacaoRepository, Solicitacao, StatusSolicitacao, ValidarCancelamento, ValidarPedido, ValidarResposta,
} from "../interfaces/solicitacao.interfaces.js";

// As datas saem como texto, lidas em UTC, como nos outros módulos
const DIA = (coluna: string) => `to_char(${coluna} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;

// As férias e as faltas injustificadas vêm prontas em JSON, para o cálculo do saldo
const SELECT = `
  SELECT s.id, s."colaboradorId", c.nome AS "colaboradorNome", c.ativo AS "colaboradorAtivo", c."usuarioId" AS "donoId",
         ${DIA("s.inicio")} AS inicio, ${DIA("s.fim")} AS fim, s.observacao, s.status, s."criadaEm",
         COALESCE(rc.nome, r.email) AS "respondidaPor", s."respondidaEm", s."motivoRecusa",
         s."respondidaEm" IS NOT NULL AND s."vistaEm" IS NULL AS nova,
         ${DIA('c."dataAdmissao"')} AS admissao, c."tipoContrato",
         COALESCE((
           SELECT json_agg(json_build_object('inicio', ${DIA("a.inicio")}, 'fim', ${DIA("a.fim")}))
           FROM "Ausencia" a WHERE a."colaboradorId" = c.id AND a.tipo = 'FERIAS'
         ), '[]') AS ferias,
         COALESCE((
           SELECT json_agg(${DIA("f.data")}) FROM "Falta" f WHERE f."colaboradorId" = c.id AND NOT f.justificada
         ), '[]') AS faltas
  FROM "Solicitacao" s
  JOIN "Colaborador" c ON c.id = s."colaboradorId"
  LEFT JOIN "Usuario" r ON r.id = s."respondidaPorId"
  LEFT JOIN "Colaborador" rc ON rc."usuarioId" = r.id`;

// Busca uma solicitação pela conexão da transação
async function buscar(client: PoolClient, id: number): Promise<Solicitacao | null> {
  const { rows } = await client.query<Solicitacao>(`${SELECT} WHERE s.id = $1`, [id]);
  return rows[0] ?? null;
}

// Trava a solicitação até o fim da transação: duas respostas ao mesmo tempo esperam uma pela outra
async function travar(client: PoolClient, id: number): Promise<Solicitacao | null> {
  const { rows } = await client.query(`SELECT 1 FROM "Solicitacao" WHERE id = $1 FOR NO KEY UPDATE`, [id]);
  return rows.length > 0 ? buscar(client, id) : null;
}

// Os valores vão sempre em $1, $2..., nunca colados no SQL
export class SolicitacaoRepository implements ISolicitacaoRepository {
  async listar(status: StatusSolicitacao | null): Promise<Solicitacao[]> {
    // As abertas primeiro, da que começa antes; depois, as encerradas mais recentes
    const { rows } = await pool.query<Solicitacao>(
      `${SELECT}
       WHERE $1::text IS NULL OR s.status = $1
       ORDER BY s.status <> 'ABERTA', CASE WHEN s.status = 'ABERTA' THEN s.inicio END, s."criadaEm" DESC, s.id DESC`,
      [status],
    );
    return rows;
  }

  async listarDoUsuario(usuarioId: number): Promise<Solicitacao[] | null> {
    const colaborador = await pool.query(`SELECT 1 FROM "Colaborador" WHERE "usuarioId" = $1`, [usuarioId]);
    if (colaborador.rows.length === 0) return null;
    const { rows } = await pool.query<Solicitacao>(
      `${SELECT} WHERE c."usuarioId" = $1 ORDER BY s."criadaEm" DESC, s.id DESC`,
      [usuarioId],
    );
    return rows;
  }

  async criar(dados: PedidoInput, usuarioId: number, validar: ValidarPedido): Promise<Solicitacao | null> {
    return emTransacao(async (client) => {
      // O colaborador sai do login e fica travado: dois pedidos ao mesmo tempo esperam um pelo outro
      const colaborador = await client.query<{ id: number; ativo: boolean; tipoContrato: "CLT" | "ESTAGIO" }>(
        `SELECT id, ativo, "tipoContrato" FROM "Colaborador" WHERE "usuarioId" = $1 FOR NO KEY UPDATE`,
        [usuarioId],
      );
      if (!colaborador.rows[0]) return null;
      const { id: colaboradorId, ativo, tipoContrato } = colaborador.rows[0];

      const outro = await client.query(
        `SELECT 1 FROM "Solicitacao"
         WHERE "colaboradorId" = $1 AND status = 'ABERTA'
           AND inicio <= $3::timestamp AT TIME ZONE 'UTC' AND fim >= $2::timestamp AT TIME ZONE 'UTC'
         LIMIT 1`,
        [colaboradorId, dados.inicio, dados.fim],
      );
      const periodo = await conferirAusencia(client, { colaboradorId, inicio: dados.inicio, fim: dados.fim }, null);
      validar({ ...periodo, ativo, tipoContrato, outroPedido: outro.rows.length > 0 });

      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "Solicitacao" ("colaboradorId", inicio, fim, observacao)
         VALUES ($1, $2::timestamp AT TIME ZONE 'UTC', $3::timestamp AT TIME ZONE 'UTC', $4) RETURNING id`,
        [colaboradorId, dados.inicio, dados.fim, dados.observacao],
      );
      const id = rows[0]!.id; // o INSERT que não falha sempre devolve a linha
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Solicitacao", entidadeId: id });
      return buscar(client, id);
    });
  }

  async cancelar(id: number, usuarioId: number, validar: ValidarCancelamento): Promise<Solicitacao | null> {
    return emTransacao(async (client) => {
      const solicitacao = await travar(client, id);
      if (!solicitacao) return null;

      validar(solicitacao);
      await client.query(`UPDATE "Solicitacao" SET status = 'CANCELADA' WHERE id = $1`, [id]);
      await registrarAuditoria(client, { usuarioId, acao: "CANCELAR", entidade: "Solicitacao", entidadeId: id });
      return buscar(client, id);
    });
  }

  // Aprovar lança as férias na mesma transação: ou os dois são salvos, ou nenhum
  async responder(id: number, resposta: RespostaInput, usuarioId: number, validar: ValidarResposta): Promise<Solicitacao | null> {
    return emTransacao(async (client) => {
      const solicitacao = await travar(client, id);
      if (!solicitacao) return null;

      const { colaboradorId, inicio, fim } = solicitacao;
      validar(solicitacao, resposta.aprovada ? await conferirAusencia(client, { colaboradorId, inicio, fim }, null) : null);

      if (resposta.aprovada) {
        await lancarAusencia(
          client, { colaboradorId, tipo: "FERIAS", inicio, fim, motivo: null }, usuarioId, { origem: "solicitacao", solicitacaoId: id },
        );
      }
      await client.query(
        `UPDATE "Solicitacao" SET status = $2, "motivoRecusa" = $3, "respondidaPorId" = $4, "respondidaEm" = now() WHERE id = $1`,
        [id, resposta.aprovada ? "APROVADA" : "RECUSADA", resposta.aprovada ? null : resposta.motivo, usuarioId],
      );
      await registrarAuditoria(client, {
        usuarioId, acao: resposta.aprovada ? "APROVAR" : "RECUSAR", entidade: "Solicitacao", entidadeId: id,
      });
      return buscar(client, id);
    });
  }

  // Não vai para a auditoria: ver a resposta não altera o pedido
  async marcarVistas(usuarioId: number): Promise<void> {
    await pool.query(
      `UPDATE "Solicitacao" s SET "vistaEm" = now() FROM "Colaborador" c
       WHERE c.id = s."colaboradorId" AND c."usuarioId" = $1 AND s."respondidaEm" IS NOT NULL AND s."vistaEm" IS NULL`,
      [usuarioId],
    );
  }
}
