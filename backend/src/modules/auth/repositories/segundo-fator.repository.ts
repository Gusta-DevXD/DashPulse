import type { PoolClient } from "pg";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import { ERROS_POR_CODIGO, LIMITES_DA_CONTA, MAXIMO_APARELHOS } from "../../../shared/regras/segundo-fator.js";
import type {
  Conferencia, ContaDaOpcao, ContaDoLogin, ISegundoFatorRepository, NovoAparelho, NovoCodigo, Reenvio,
} from "../interfaces/segundo-fator.interfaces.js";

// A própria auditoria serve de contador, como nos links de senha. Trocar a senha recomeça a
// contagem: quem descobriu a senha antiga não deixa a dona da conta trancada do lado de fora
async function contar(client: PoolClient, usuarioId: number) {
  const { rows } = await client.query<{ recentes: number; envios: number; erros: number }>(
    `SELECT count(*) FILTER (WHERE acao = 'ENVIAR_CODIGO' AND "criadoEm" > now() - interval '15 minutes')::int AS recentes,
            count(*) FILTER (WHERE acao = 'ENVIAR_CODIGO')::int AS envios,
            count(*) FILTER (WHERE acao = 'LOGIN_FALHOU' AND detalhes->>'motivo' = 'CODIGO')::int AS erros
       FROM "LogAuditoria"
      WHERE "usuarioId" = $1 AND "criadoEm" > now() - interval '24 hours'
        AND "criadoEm" > coalesce(
          (SELECT max("criadoEm") FROM "LogAuditoria" WHERE "usuarioId" = $1 AND acao IN ('DEFINIR_SENHA', 'TROCAR_SENHA')),
          '-infinity')`,
    [usuarioId],
  );
  const { recentes, envios, erros } = rows[0]!;
  const errouDemais = erros >= LIMITES_DA_CONTA.errosPorDia;
  return {
    errouDemais,
    podeEnviar: !errouDemais && recentes < LIMITES_DA_CONTA.enviosEm15Min && envios < LIMITES_DA_CONTA.enviosPorDia,
  };
}

// Trava o usuário e só depois lê o código: dois pedidos juntos passam um de cada vez,
// e o segundo já enxerga o que o primeiro fez. null = o login não vale mais
async function travar(client: PoolClient, desafioHash: string) {
  const { rows: usuarios } = await client.query<ContaDoLogin & { ativo: boolean }>(
    `SELECT id, email, perfil, ativo, "versaoSessao" FROM "Usuario"
      WHERE id = (SELECT "usuarioId" FROM "CodigoLogin" WHERE "desafioHash" = $1) FOR NO KEY UPDATE`,
    [desafioHash],
  );
  if (!usuarios[0]?.ativo) return null;
  const { ativo: _, ...usuario } = usuarios[0];

  // A data vem da API, que foi quem calculou o vencimento
  const { rows } = await client.query<{ id: number; codigoHash: string }>(
    `SELECT id, "codigoHash" FROM "CodigoLogin"
      WHERE "desafioHash" = $1 AND "expiraEm" > $2 AND "versaoSessao" = $3 AND tentativas < $4`,
    [desafioHash, new Date(), usuario.versaoSessao, ERROS_POR_CODIGO],
  );
  return rows[0] ? { usuario, codigo: rows[0] } : null;
}

const auditar = (client: PoolClient, usuarioId: number, acao: Parameters<typeof registrarAuditoria>[1]["acao"], detalhes: Record<string, unknown>) =>
  registrarAuditoria(client, { usuarioId, acao, entidade: "Usuario", entidadeId: usuarioId, detalhes });

export class SegundoFatorRepository implements ISegundoFatorRepository {
  async criarCodigo(conta: ContaDoLogin, novo: NovoCodigo, ip: string | undefined): Promise<boolean> {
    return emTransacao(async (client) => {
      // Trava o usuário: dois logins juntos não passam os dois pela última vaga
      await client.query(`SELECT 1 FROM "Usuario" WHERE id = $1 FOR NO KEY UPDATE`, [conta.id]);
      if (!(await contar(client, conta.id)).podeEnviar) return false;

      // Aproveita para apagar os vencidos da mesma pessoa
      await client.query(`DELETE FROM "CodigoLogin" WHERE "usuarioId" = $1 AND "expiraEm" < $2`, [conta.id, new Date()]);
      await client.query(
        `INSERT INTO "CodigoLogin" ("usuarioId", "desafioHash", "codigoHash", "versaoSessao", "expiraEm") VALUES ($1, $2, $3, $4, $5)`,
        [conta.id, novo.desafioHash, novo.codigoHash, conta.versaoSessao, novo.expiraEm],
      );
      await auditar(client, conta.id, "ENVIAR_CODIGO", { ip });
      return true;
    });
  }

  // As tentativas erradas continuam contando: reenviar não dá mais chances
  async trocarCodigo(novo: NovoCodigo, ip: string | undefined): Promise<Reenvio> {
    return emTransacao(async (client) => {
      const aberto = await travar(client, novo.desafioHash);
      if (!aberto) return { situacao: "ENCERRADO" };
      if (!(await contar(client, aberto.usuario.id)).podeEnviar) return { situacao: "BLOQUEADO" };

      await client.query(`UPDATE "CodigoLogin" SET "codigoHash" = $2, "expiraEm" = $3 WHERE id = $1`, [
        aberto.codigo.id, novo.codigoHash, novo.expiraEm,
      ]);
      await auditar(client, aberto.usuario.id, "ENVIAR_CODIGO", { ip });
      return { situacao: "TROCADO", usuario: aberto.usuario };
    });
  }

  async conferir(
    desafioHash: string, codigoHash: string, aparelho: NovoAparelho | null, ip: string | undefined,
  ): Promise<Conferencia> {
    return emTransacao(async (client) => {
      const aberto = await travar(client, desafioHash);
      if (!aberto) return { situacao: "ENCERRADO" };
      const { usuario, codigo } = aberto;
      if ((await contar(client, usuario.id)).errouDemais) return { situacao: "BLOQUEADO" };

      if (codigo.codigoHash !== codigoHash) {
        const { rows } = await client.query<{ tentativas: number }>(
          `UPDATE "CodigoLogin" SET tentativas = tentativas + 1 WHERE id = $1 RETURNING tentativas`,
          [codigo.id],
        );
        await auditar(client, usuario.id, "LOGIN_FALHOU", { ip, motivo: "CODIGO" });
        return { situacao: rows[0]!.tentativas >= ERROS_POR_CODIGO ? "ENCERRADO" : "ERRADO" };
      }

      // Vale uma vez só
      await client.query(`DELETE FROM "CodigoLogin" WHERE id = $1`, [codigo.id]);
      if (aparelho) await this.lembrar(client, usuario.id, aparelho);
      return { situacao: "CERTO", usuario };
    });
  }

  // Grava o aparelho e apaga os vencidos e os que passam do máximo, do mais antigo
  private async lembrar(client: PoolClient, usuarioId: number, { tokenHash, expiraEm }: NovoAparelho): Promise<void> {
    await client.query(`INSERT INTO "AparelhoLembrado" ("usuarioId", "tokenHash", "expiraEm") VALUES ($1, $2, $3)`, [
      usuarioId, tokenHash, expiraEm,
    ]);
    await client.query(
      `DELETE FROM "AparelhoLembrado" WHERE "usuarioId" = $1 AND ("expiraEm" < $2 OR id NOT IN
         (SELECT id FROM "AparelhoLembrado" WHERE "usuarioId" = $1 ORDER BY id DESC LIMIT $3))`,
      [usuarioId, new Date(), MAXIMO_APARELHOS],
    );
  }

  // O usuário entra na busca: o aparelho lembrado por uma pessoa não serve para outra
  async aparelhoValido(usuarioId: number, tokenHash: string): Promise<boolean> {
    const { rowCount } = await pool.query(
      `SELECT 1 FROM "AparelhoLembrado" WHERE "tokenHash" = $1 AND "usuarioId" = $2 AND "expiraEm" > $3`,
      [tokenHash, usuarioId, new Date()],
    );
    return rowCount === 1;
  }

  async buscarOpcao(usuarioId: number): Promise<ContaDaOpcao | null> {
    const { rows } = await pool.query<ContaDaOpcao>(
      `SELECT perfil, "senhaHash", "pedirCodigo" FROM "Usuario" WHERE id = $1`,
      [usuarioId],
    );
    return rows[0] ?? null;
  }

  // Só registra na auditoria quando a opção muda de fato
  async mudarOpcao(usuarioId: number, ativo: boolean, ip: string | undefined): Promise<void> {
    await emTransacao(async (client) => {
      const { rowCount } = await client.query(
        `UPDATE "Usuario" SET "pedirCodigo" = $2 WHERE id = $1 AND "pedirCodigo" <> $2`,
        [usuarioId, ativo],
      );
      if (rowCount) await auditar(client, usuarioId, ativo ? "ATIVAR_SEGUNDO_FATOR" : "DESATIVAR_SEGUNDO_FATOR", { ip });
    });
  }
}
