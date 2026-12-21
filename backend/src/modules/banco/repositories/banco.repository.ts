import type { PoolClient } from "pg";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { AjusteInput } from "../dto/banco.dto.js";
import type { Ajuste, DadosBanco, IBancoRepository, ValidarAjuste } from "../interfaces/banco.interfaces.js";

const DIA = (coluna: string) => `to_char(${coluna} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;
const SELECT = `SELECT id, "colaboradorId", ${DIA("data")} AS data, minutos, tipo, motivo FROM "AjusteHoras"`;

export class BancoRepository implements IBancoRepository {
  async dadosDoBanco(colaboradorId: number): Promise<DadosBanco | null> {
    const c = await pool.query<{ nome: string; desde: string | null }>(
      `SELECT nome, ${DIA('"controleHorasDesde"')} AS desde FROM "Colaborador" WHERE id = $1`,
      [colaboradorId],
    );
    if (!c.rows[0]) return null;
    return { nome: c.rows[0].nome, desde: c.rows[0].desde, ajustes: await this.listarAjustes(colaboradorId) };
  }

  async colaboradorDoUsuario(usuarioId: number): Promise<number | null> {
    const { rows } = await pool.query<{ id: number }>(`SELECT id FROM "Colaborador" WHERE "usuarioId" = $1`, [usuarioId]);
    return rows[0]?.id ?? null;
  }

  async definirInicio(colaboradorId: number, data: string, usuarioId: number): Promise<boolean> {
    return emTransacao(async (client) => {
      const atual = await client.query<{ desde: string | null }>(
        `SELECT ${DIA('"controleHorasDesde"')} AS desde FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
        [colaboradorId],
      );
      if (!atual.rows[0]) return false;
      await client.query(`UPDATE "Colaborador" SET "controleHorasDesde" = $1::timestamp AT TIME ZONE 'UTC' WHERE id = $2`, [data, colaboradorId]);
      await registrarAuditoria(client, {
        usuarioId, acao: "EDITAR", entidade: "Colaborador", entidadeId: colaboradorId,
        detalhes: { anterior: { controleHorasDesde: atual.rows[0].desde }, controleHorasDesde: data },
      });
      return true;
    });
  }

  async listarAjustes(colaboradorId: number): Promise<Ajuste[]> {
    const { rows } = await pool.query<Ajuste>(`${SELECT} WHERE "colaboradorId" = $1 ORDER BY data DESC, id DESC`, [colaboradorId]);
    return rows;
  }

  async criarAjuste(dados: AjusteInput, usuarioId: number, validar: ValidarAjuste): Promise<Ajuste> {
    return emTransacao(async (client: PoolClient) => {
      // Trava o colaborador: dois saldos iniciais ao mesmo tempo esperam um pelo outro
      const c = await client.query<{ desde: string | null }>(
        `SELECT ${DIA('"controleHorasDesde"')} AS desde FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
        [dados.colaboradorId],
      );
      const inicial = await client.query(
        `SELECT 1 FROM "AjusteHoras" WHERE "colaboradorId" = $1 AND tipo = 'SALDO_INICIAL' LIMIT 1`,
        [dados.colaboradorId],
      );
      validar({ existe: c.rows.length > 0, desde: c.rows[0]?.desde ?? null, saldoInicialExiste: inicial.rows.length > 0 });

      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "AjusteHoras" ("colaboradorId", data, minutos, tipo, motivo)
         VALUES ($1, $2::timestamp AT TIME ZONE 'UTC', $3, $4, $5) RETURNING id`,
        [dados.colaboradorId, dados.data, dados.minutos, dados.tipo, dados.motivo],
      );
      const id = rows[0]!.id;
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "AjusteHoras", entidadeId: id });
      return (await client.query<Ajuste>(`${SELECT} WHERE id = $1`, [id])).rows[0]!;
    });
  }

  async excluirAjuste(id: number, usuarioId: number): Promise<boolean> {
    return emTransacao(async (client) => {
      const atual = await client.query<Ajuste>(`${SELECT} WHERE id = $1 FOR UPDATE`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return false;
      await client.query(`DELETE FROM "AjusteHoras" WHERE id = $1`, [id]);
      await registrarAuditoria(client, { usuarioId, acao: "EXCLUIR", entidade: "AjusteHoras", entidadeId: id, detalhes: { anterior } });
      return true;
    });
  }
}
