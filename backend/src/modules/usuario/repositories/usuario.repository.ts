import type { PoolClient } from "pg";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { Paginacao } from "../../../shared/validation/paginacao.js";
import type { UsuarioInput } from "../dto/usuario.dto.js";
import type { Acesso, IUsuarioGestaoRepository, RegrasUsuario, Usuario } from "../interfaces/usuario.interfaces.js";

const SELECIONAR = `SELECT u.id, u.email, u.perfil, u.ativo, u."criadoEm",
  u."senhaHash" IS NULL AS "convitePendente",
  CASE WHEN c.id IS NULL THEN NULL ELSE json_build_object('id', c.id, 'nome', c.nome) END AS colaborador
  FROM "Usuario" u LEFT JOIN "Colaborador" c ON c."usuarioId" = u.id`;

const ACESSOS = `FROM "LogAuditoria"
  WHERE "usuarioId" = $1 AND acao IN ('LOGIN', 'LOGIN_FALHOU', 'LOGOUT', 'TOKEN_REUTILIZADO')`;

async function ler(banco: Pick<PoolClient, "query">, id: number): Promise<Usuario | null> {
  const { rows } = await banco.query<Usuario>(`${SELECIONAR} WHERE u.id = $1`, [id]);
  return rows[0] ?? null;
}

// Trava os ADMINs ativos até o fim da transação e diz se o autor ainda é um deles.
// Assim dois admins não desativam um ao outro ao mesmo tempo, e sempre sobra um:
// quem altera é um admin ativo, e não pode tirar a si mesmo
async function autorContinuaAdmin(client: PoolClient, autorId: number): Promise<boolean> {
  const { rows } = await client.query<{ id: number }>(
    `SELECT id FROM "Usuario" WHERE perfil = 'ADMIN' AND ativo ORDER BY id FOR NO KEY UPDATE`,
  );
  return rows.some((admin) => admin.id === autorId);
}

// Trava o colaborador antes de conferir de quem ele é
async function conferirVinculo(client: PoolClient, colaboradorId: number | null, usuarioId: number | null, regras: RegrasUsuario) {
  if (colaboradorId === null) return;
  const { rows } = await client.query<{ usuarioId: number | null }>(
    `SELECT "usuarioId" FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
    [colaboradorId],
  );
  regras.vinculo(rows[0]?.usuarioId, usuarioId);
}

// Liga o usuário ao colaborador escolhido e solta o anterior
async function vincular(client: PoolClient, usuarioId: number, colaboradorId: number | null) {
  await client.query(`UPDATE "Colaborador" SET "usuarioId" = NULL WHERE "usuarioId" = $1 AND id IS DISTINCT FROM $2`, [
    usuarioId, colaboradorId,
  ]);
  if (colaboradorId !== null) {
    await client.query(`UPDATE "Colaborador" SET "usuarioId" = $1 WHERE id = $2`, [usuarioId, colaboradorId]);
  }
}

// Erros do banco (e-mail repetido) sobem para o service tratar
export class UsuarioGestaoRepository implements IUsuarioGestaoRepository {
  async listar({ pagina, porPagina }: Paginacao): Promise<{ itens: Usuario[]; total: number }> {
    const [itens, contagem] = await Promise.all([
      pool.query<Usuario>(`${SELECIONAR} ORDER BY u.email LIMIT $1 OFFSET $2`, [porPagina, (pagina - 1) * porPagina]),
      pool.query<{ total: number }>(`SELECT count(*)::int AS total FROM "Usuario"`),
    ]);
    return { itens: itens.rows, total: contagem.rows[0]!.total };
  }

  buscarPorId(id: number): Promise<Usuario | null> {
    return ler(pool, id);
  }

  async criar(dados: UsuarioInput, autorId: number, regras: RegrasUsuario): Promise<Usuario> {
    return emTransacao(async (client) => {
      regras.autor(await autorContinuaAdmin(client, autorId));
      await conferirVinculo(client, dados.colaboradorId, null, regras);

      // Nasce sem senha: quem cria é a própria pessoa, pelo link do convite
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "Usuario" (email, perfil) VALUES ($1, $2) RETURNING id`,
        [dados.email, dados.perfil],
      );
      const id = rows[0]!.id;
      await vincular(client, id, dados.colaboradorId);

      await registrarAuditoria(client, { usuarioId: autorId, acao: "CRIAR", entidade: "Usuario", entidadeId: id });
      return (await ler(client, id))!;
    });
  }

  async editar(id: number, dados: UsuarioInput, autorId: number, regras: RegrasUsuario): Promise<Usuario | null> {
    return emTransacao(async (client) => {
      regras.autor(await autorContinuaAdmin(client, autorId));
      const anterior = await ler(client, id);
      if (!anterior) return null;
      await conferirVinculo(client, dados.colaboradorId, id, regras);

      // Mudar e-mail ou perfil derruba as sessões; mudar o e-mail também invalida o link enviado ao antigo
      const mudouEmail = dados.email !== anterior.email;
      const mudouAcesso = mudouEmail || dados.perfil !== anterior.perfil;
      await client.query(
        `UPDATE "Usuario" SET email = $2, perfil = $3, "versaoSessao" = "versaoSessao" + $4 WHERE id = $1`,
        [id, dados.email, dados.perfil, mudouAcesso ? 1 : 0],
      );
      if (mudouEmail) await client.query(`DELETE FROM "TokenSenha" WHERE "usuarioId" = $1`, [id]);
      await vincular(client, id, dados.colaboradorId);

      const { email, perfil, ativo, colaborador } = anterior;
      await registrarAuditoria(client, {
        usuarioId: autorId, acao: "EDITAR", entidade: "Usuario", entidadeId: id,
        detalhes: { anterior: { email, perfil, ativo, colaboradorId: colaborador?.id ?? null } },
      });
      return ler(client, id);
    });
  }

  async alterarStatus(id: number, ativo: boolean, autorId: number, regras: RegrasUsuario): Promise<Usuario | null> {
    return emTransacao(async (client) => {
      regras.autor(await autorContinuaAdmin(client, autorId));

      // Desativar derruba as sessões e os links
      const { rowCount } = await client.query(
        `UPDATE "Usuario" SET ativo = $2, "versaoSessao" = "versaoSessao" + $3 WHERE id = $1`,
        [id, ativo, ativo ? 0 : 1],
      );
      if (!rowCount) return null;
      if (!ativo) await client.query(`DELETE FROM "TokenSenha" WHERE "usuarioId" = $1`, [id]);

      const acao = ativo ? "ATIVAR" : "DESATIVAR";
      await registrarAuditoria(client, { usuarioId: autorId, acao, entidade: "Usuario", entidadeId: id });
      return ler(client, id);
    });
  }

  async registrarConvite(usuarioId: number, autorId: number): Promise<void> {
    await registrarAuditoria(pool, { usuarioId: autorId, acao: "ENVIAR_CONVITE", entidade: "Usuario", entidadeId: usuarioId });
  }

  async listarAcessos(usuarioId: number, { pagina, porPagina }: Paginacao): Promise<{ itens: Acesso[]; total: number }> {
    const [itens, contagem] = await Promise.all([
      pool.query<Acesso>(
        `SELECT acao, "criadoEm", detalhes->>'ip' AS ip, detalhes->>'motivo' AS motivo ${ACESSOS}
         ORDER BY "criadoEm" DESC, id DESC LIMIT $2 OFFSET $3`,
        [usuarioId, porPagina, (pagina - 1) * porPagina],
      ),
      pool.query<{ total: number }>(`SELECT count(*)::int AS total ${ACESSOS}`, [usuarioId]),
    ]);
    return { itens: itens.rows, total: contagem.rows[0]!.total };
  }
}
