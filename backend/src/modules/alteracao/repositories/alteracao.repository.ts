import { pool } from "../../../shared/database/pool.js";
import { ACOES_LIDAS, type RegistroAlteracao } from "../../../shared/regras/alteracoes.js";
import type { Descricao, IAlteracaoRepository } from "../interfaces/alteracao.interfaces.js";

// Quantos registros ler: cabem 8 importações cheias, de 200 pessoas cada
const LEITURA = 2000;

// O que cada tabela empresta à lista: o nome, de quem é e o tipo. Mais nenhuma coluna é lida
const REGISTROS = `
  SELECT 'Colaborador' AS entidade, id, nome, id AS "colaboradorId", NULL AS tipo FROM "Colaborador"
  UNION ALL SELECT 'Usuario', id, email, NULL, NULL FROM "Usuario"
  UNION ALL SELECT 'Cargo', id, nome, NULL, NULL FROM "Cargo"
  UNION ALL SELECT 'Feriado', id, nome, NULL, NULL FROM "Feriado"
  UNION ALL SELECT 'Horario', id, nome, NULL, NULL FROM "Horario"
  UNION ALL SELECT 'TipoVale', id, nome, NULL, NULL FROM "TipoVale"
  UNION ALL SELECT 'Evento', id, titulo, NULL, NULL FROM "Evento"
  UNION ALL SELECT 'FechamentoVale', id, mes, NULL, NULL FROM "FechamentoVale"
  UNION ALL SELECT 'Solicitacao', id, NULL, "colaboradorId", tipo::text FROM "Solicitacao"
  UNION ALL SELECT 'Ausencia', id, NULL, "colaboradorId", tipo::text FROM "Ausencia"
  UNION ALL SELECT 'Falta', id, NULL, "colaboradorId", NULL FROM "Falta"
  UNION ALL SELECT 'Exame', id, NULL, "colaboradorId", NULL FROM "Exame"
  UNION ALL SELECT 'Anexo', id, NULL, "colaboradorId", NULL FROM "Anexo"
  UNION ALL SELECT 'AjusteHoras', id, NULL, "colaboradorId", NULL FROM "AjusteHoras"
  UNION ALL SELECT 'ValeColaborador', id, NULL, "colaboradorId", NULL FROM "ValeColaborador"`;

export class AlteracaoRepository implements IAlteracaoRepository {
  // O JOIN traz o e-mail de quem fez (usuário nunca é excluído, só inativado)
  async ultimosRegistros(entidades: string[]): Promise<RegistroAlteracao[]> {
    const { rows } = await pool.query<RegistroAlteracao>(
      `SELECT l.id, l."criadoEm" AS quando, u.email AS autor, l.entidade, l.acao
       FROM "LogAuditoria" l JOIN "Usuario" u ON u.id = l."usuarioId"
       WHERE l.entidade = ANY($1) AND l.acao = ANY($2)
       ORDER BY l.id DESC LIMIT $3`,
      [entidades, ACOES_LIDAS, LEITURA],
    );
    return rows;
  }

  // "r" é o registro como está hoje. Se ele não existe mais, "x" é o que a exclusão, sempre
  // posterior, guardou na auditoria: daqui só saem o nome, o tipo e de quem era
  async descrever(ids: number[]): Promise<Map<number, Descricao>> {
    const { rows } = await pool.query<Descricao & { id: number }>(
      `SELECT l.id, c.id AS "colaboradorId",
              COALESCE(r.tipo, CASE WHEN l.entidade = 'Ausencia' THEN x.anterior->>'tipo' END) AS tipo,
              COALESCE(c.nome, r.nome, x.anterior->>'nome', x.anterior->>'titulo', x.anterior->>'mes') AS nome
       FROM "LogAuditoria" l
       LEFT JOIN (${REGISTROS}) r ON r.entidade = l.entidade AND r.id = l."entidadeId"
       LEFT JOIN LATERAL (
         SELECT e.detalhes->'anterior' AS anterior FROM "LogAuditoria" e
         WHERE r.id IS NULL AND e.id >= l.id AND e.acao = 'EXCLUIR'
           AND e.entidade = l.entidade AND e."entidadeId" = l."entidadeId"
         ORDER BY e.id LIMIT 1
       ) x ON true
       LEFT JOIN "Colaborador" c ON c.id = COALESCE(r."colaboradorId", (x.anterior->>'colaboradorId')::int)
       WHERE l.id = ANY($1::int[])`,
      [ids],
    );
    return new Map(rows.map(({ id, ...descricao }) => [id, descricao]));
  }
}
