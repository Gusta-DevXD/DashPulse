import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { RegistroCargo } from "../../../shared/regras/historico-cargo.js";
import type { CargoInput } from "../dto/cargo.dto.js";
import type { Cargo, ICargoRepository, ValidarEstagiarios } from "../interfaces/cargo.interfaces.js";

// Colunas devolvidas em todas as consultas. O pg já entrega o numeric como texto
const COLUNAS = `id, nome, descricao, "salarioReferencia", "cargaHorariaSemanal"`;

// Os valores vão sempre em $1, $2..., nunca colados no SQL (evita SQL injection).
// Erros do banco (nome repetido, cargo em uso) sobem para o service tratar
export class CargoRepository implements ICargoRepository {
  async listar(): Promise<Cargo[]> {
    const { rows } = await pool.query<Cargo>(`SELECT ${COLUNAS} FROM "Cargo" ORDER BY nome`);
    return rows;
  }

  async buscarPorId(id: number): Promise<Cargo | null> {
    const { rows } = await pool.query<Cargo>(`SELECT ${COLUNAS} FROM "Cargo" WHERE id = $1`, [id]);
    return rows[0] ?? null;
  }

  // O JOIN traz o e-mail de quem fez (usuário nunca é excluído, só inativado)
  async historico(id: number): Promise<RegistroCargo[]> {
    const { rows } = await pool.query<RegistroCargo>(
      `SELECT l.acao, l."criadoEm" AS quando, u.email AS autor, l.detalhes->'anterior' AS anterior
         FROM "LogAuditoria" l JOIN "Usuario" u ON u.id = l."usuarioId"
        WHERE l.entidade = 'Cargo' AND l."entidadeId" = $1 AND l.acao IN ('CRIAR', 'EDITAR')
        ORDER BY l.id`,
      [id],
    );
    return rows;
  }

  async criar(dados: CargoInput, usuarioId: number): Promise<Cargo> {
    return emTransacao(async (client) => {
      const { rows } = await client.query<Cargo>(
        `INSERT INTO "Cargo" (nome, descricao, "salarioReferencia", "cargaHorariaSemanal")
         VALUES ($1, $2, $3, $4) RETURNING ${COLUNAS}`,
        [dados.nome, dados.descricao, dados.salarioReferencia, dados.cargaHorariaSemanal],
      );
      const cargo = rows[0]!; // o INSERT que não falha sempre devolve a linha

      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Cargo", entidadeId: cargo.id });
      return cargo;
    });
  }

  async editar(
    id: number,
    dados: CargoInput,
    usuarioId: number,
    validarEstagiarios: ValidarEstagiarios,
  ): Promise<Cargo | null> {
    return emTransacao(async (client) => {
      // Guarda como estava, para a auditoria. Trava a linha até o UPDATE
      const atual = await client.query<Cargo>(`SELECT ${COLUNAS} FROM "Cargo" WHERE id = $1 FOR NO KEY UPDATE`, [id]);
      const anterior = atual.rows[0];
      if (!anterior) return null; // não existe: nada mudou, então nada a registrar

      const { rows } = await client.query<Cargo>(
        `UPDATE "Cargo"
         SET nome = $1, descricao = $2, "salarioReferencia" = $3, "cargaHorariaSemanal" = $4
         WHERE id = $5 RETURNING ${COLUNAS}`,
        [dados.nome, dados.descricao, dados.salarioReferencia, dados.cargaHorariaSemanal, id],
      );
      const cargo = rows[0]!; // a linha está travada, então o UPDATE sempre a encontra

      // A checagem vem depois do UPDATE, que já travou o cargo: um estagiário
      // sendo cadastrado ao mesmo tempo termina antes e aparece aqui
      const estagiarios = await client.query(
        `SELECT 1 FROM "Colaborador" WHERE "cargoId" = $1 AND "tipoContrato" = 'ESTAGIO' AND ativo LIMIT 1`,
        [id],
      );
      validarEstagiarios(estagiarios.rows.length > 0);

      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "Cargo", entidadeId: id, detalhes: { anterior } });
      return cargo;
    });
  }

  async excluir(id: number, usuarioId: number): Promise<boolean> {
    return emTransacao(async (client) => {
      // O RETURNING devolve a linha apagada, que fica guardada na auditoria
      const { rows } = await client.query<Cargo>(`DELETE FROM "Cargo" WHERE id = $1 RETURNING ${COLUNAS}`, [id]);
      const anterior = rows[0];
      if (!anterior) return false;

      await registrarAuditoria(client, { usuarioId, acao: "EXCLUIR", entidade: "Cargo", entidadeId: id, detalhes: { anterior } });
      return true;
    });
  }
}
