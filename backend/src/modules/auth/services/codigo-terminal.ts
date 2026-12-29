import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import { DURACAO_CODIGO_MS, ERROS_POR_CODIGO, gerarCodigo, hashDoCodigo } from "../../../shared/regras/segundo-fator.js";

// Para quando o e-mail não sai: troca o código do login mais recente do ADMIN e o devolve.
// Só roda pelo terminal do servidor. A senha já foi conferida, porque o login está aberto.
// O segredo precisa ser o mesmo da API
export async function codigoDoAdmin(email: string, segredo: string): Promise<string> {
  return emTransacao(async (client) => {
    const { rows: admins } = await client.query<{ id: number; versaoSessao: number }>(
      `SELECT id, "versaoSessao" FROM "Usuario" WHERE email = $1 AND perfil = 'ADMIN' AND ativo FOR NO KEY UPDATE`,
      [email.trim().toLowerCase()],
    );
    const admin = admins[0];
    if (!admin) throw new Error("Não há um ADMIN ativo com esse e-mail.");

    const { rows } = await client.query<{ id: number; desafioHash: string }>(
      `SELECT id, "desafioHash" FROM "CodigoLogin"
        WHERE "usuarioId" = $1 AND "versaoSessao" = $2 AND "expiraEm" > $3 AND tentativas < $4
        ORDER BY id DESC LIMIT 1`,
      [admin.id, admin.versaoSessao, new Date(), ERROS_POR_CODIGO],
    );
    const login = rows[0];
    if (!login) throw new Error("Nenhum login esperando o código. Entre com e-mail e senha no site e rode o comando de novo.");

    const codigo = gerarCodigo();
    await client.query(`UPDATE "CodigoLogin" SET "codigoHash" = $2, "expiraEm" = $3 WHERE id = $1`, [
      login.id, hashDoCodigo(codigo, login.desafioHash, segredo), new Date(Date.now() + DURACAO_CODIGO_MS),
    ]);
    // Quem roda o comando não é um usuário: o registro fica no próprio admin
    await registrarAuditoria(client, {
      usuarioId: admin.id, acao: "ENVIAR_CODIGO", entidade: "Usuario", entidadeId: admin.id, detalhes: { origem: "terminal" },
    });
    return codigo;
  });
}
