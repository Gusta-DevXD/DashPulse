import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { TipoValeInput } from "../dto/tipo-vale.dto.js";
import type { ITipoValeRepository, TipoVale, ValidarTipoVale } from "../interfaces/tipo-vale.interfaces.js";

// O pg já entrega o numeric como texto
const COLUNAS = `id, nome, base, "valorPadrao", "descontaFaltas", ativo`;

// Valores de $1 a $5, na ordem usada no INSERT e no UPDATE
const valores = (d: TipoValeInput) => [d.nome, d.base, d.valorPadrao, d.descontaFaltas, d.ativo];

// Erros do banco (nome repetido, tipo em uso) sobem para o service tratar
export class TipoValeRepository implements ITipoValeRepository {
  async listar(): Promise<TipoVale[]> {
    const { rows } = await pool.query<TipoVale>(`SELECT ${COLUNAS} FROM "TipoVale" ORDER BY nome`);
    return rows;
  }

  async buscarPorId(id: number): Promise<TipoVale | null> {
    const { rows } = await pool.query<TipoVale>(`SELECT ${COLUNAS} FROM "TipoVale" WHERE id = $1`, [id]);
    return rows[0] ?? null;
  }

  async criar(dados: TipoValeInput, usuarioId: number): Promise<TipoVale> {
    return emTransacao(async (client) => {
      const { rows } = await client.query<TipoVale>(
        `INSERT INTO "TipoVale" (nome, base, "valorPadrao", "descontaFaltas", ativo)
         VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUNAS}`,
        valores(dados),
      );
      const tipo = rows[0]!; // o INSERT que não falha sempre devolve a linha
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "TipoVale", entidadeId: tipo.id });
      return tipo;
    });
  }

  async editar(id: number, dados: TipoValeInput, usuarioId: number, validar: ValidarTipoVale): Promise<TipoVale | null> {
    return emTransacao(async (client) => {
      // Trava a linha: um vale sendo criado com este tipo termina antes ou espera a edição
      const atual = await client.query<TipoVale>(`SELECT ${COLUNAS} FROM "TipoVale" WHERE id = $1 FOR NO KEY UPDATE`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return null; // não existe: nada mudou, então nada a registrar

      const vales = await client.query(`SELECT 1 FROM "ValeColaborador" WHERE "tipoId" = $1 LIMIT 1`, [id]);
      validar({ baseAtual: anterior.base, emUso: vales.rows.length > 0 });

      const { rows } = await client.query<TipoVale>(
        `UPDATE "TipoVale"
         SET nome = $1, base = $2, "valorPadrao" = $3, "descontaFaltas" = $4, ativo = $5
         WHERE id = $6 RETURNING ${COLUNAS}`,
        [...valores(dados), id],
      );
      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "TipoVale", entidadeId: id, detalhes: { anterior } });
      return rows[0]!; // a linha está travada, então o UPDATE sempre a encontra
    });
  }

  async excluir(id: number, usuarioId: number): Promise<boolean> {
    return emTransacao(async (client) => {
      const { rows } = await client.query<TipoVale>(`DELETE FROM "TipoVale" WHERE id = $1 RETURNING ${COLUNAS}`, [id]);
      const anterior = rows[0];
      if (!anterior) return false;

      await registrarAuditoria(client, { usuarioId, acao: "EXCLUIR", entidade: "TipoVale", entidadeId: id, detalhes: { anterior } });
      return true;
    });
  }
}
