// Alterações de usuário usadas por mais de um módulo. Quem chama abre a transação
import type { PoolClient } from "pg";
import { registrarAuditoria } from "./auditoria.js";

// Trava os ADMINs ativos até o fim da transação e diz se o autor ainda é um deles.
// Assim dois admins não desativam um ao outro ao mesmo tempo, e sempre sobra um:
// quem altera é um admin ativo, e não pode tirar a si mesmo
export async function autorContinuaAdmin(client: PoolClient, autorId: number): Promise<boolean> {
  const { rows } = await client.query<{ id: number }>(
    `SELECT id FROM "Usuario" WHERE perfil = 'ADMIN' AND ativo ORDER BY id FOR NO KEY UPDATE`,
  );
  return rows.some((admin) => admin.id === autorId);
}

// Todos os aparelhos voltam a pedir o código. Chamada quando a senha, o e-mail ou o acesso mudam
export async function esquecerAparelhos(client: PoolClient, usuarioId: number): Promise<void> {
  await client.query(`DELETE FROM "AparelhoLembrado" WHERE "usuarioId" = $1`, [usuarioId]);
}

// Ativa ou desativa, com o registro. Desativar derruba as sessões, os links e os aparelhos lembrados.
// Não confere quem pode: isso é de quem chama. false: o usuário não existe
export async function mudarStatusDoUsuario(
  client: PoolClient,
  id: number,
  ativo: boolean,
  autorId: number,
  detalhes?: Record<string, unknown>,
): Promise<boolean> {
  const { rowCount } = await client.query(
    `UPDATE "Usuario" SET ativo = $2, "versaoSessao" = "versaoSessao" + $3 WHERE id = $1`,
    [id, ativo, ativo ? 0 : 1],
  );
  if (!rowCount) return false;
  if (!ativo) {
    await client.query(`DELETE FROM "TokenSenha" WHERE "usuarioId" = $1`, [id]);
    await esquecerAparelhos(client, id);
  }

  await registrarAuditoria(client, {
    usuarioId: autorId, acao: ativo ? "ATIVAR" : "DESATIVAR", entidade: "Usuario", entidadeId: id,
    ...(detalhes ? { detalhes } : {}),
  });
  return true;
}
