import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import { horasDoLink, type LinkSenha } from "../../auth/providers/link-senha.provider.js";
import { UsuarioSchema } from "../dto/usuario.dto.js";

// Cria o ADMIN, ou recupera o acesso de um que já existe. Devolve o link para criar a senha.
// Só roda pelo terminal do servidor: não existe rota para isto
export async function prepararAdmin(email: string, links: LinkSenha): Promise<{ link: string; horas: number }> {
  const dados = UsuarioSchema.safeParse({ email, perfil: "ADMIN" });
  if (!dados.success) throw new Error("Informe um e-mail válido.");

  const admin = await emTransacao(async (client) => {
    const { rows } = await client.query<{ id: number; perfil: string; ativo: boolean; pendente: boolean }>(
      `SELECT id, perfil, ativo, "senhaHash" IS NULL AS pendente FROM "Usuario" WHERE email = $1 FOR NO KEY UPDATE`,
      [dados.data.email],
    );
    let usuario = rows[0];
    // Não promove ninguém: um e-mail digitado errado daria acesso total a outra pessoa
    if (usuario && usuario.perfil !== "ADMIN") {
      throw new Error("Esse e-mail é de um usuário que não é ADMIN. Mude o perfil pelo sistema.");
    }

    // Quem roda o comando não é um usuário: o registro fica no próprio admin
    const auditar = (id: number, acao: "CRIAR" | "ATIVAR") =>
      registrarAuditoria(client, { usuarioId: id, acao, entidade: "Usuario", entidadeId: id, detalhes: { origem: "terminal" } });

    if (!usuario) {
      const criado = await client.query<{ id: number }>(
        `INSERT INTO "Usuario" (email, perfil) VALUES ($1, 'ADMIN') RETURNING id`,
        [dados.data.email],
      );
      usuario = { id: criado.rows[0]!.id, perfil: "ADMIN", ativo: true, pendente: true };
      await auditar(usuario.id, "CRIAR");
    } else if (!usuario.ativo) {
      // O link não funciona para usuário inativo
      await client.query(`UPDATE "Usuario" SET ativo = true WHERE id = $1`, [usuario.id]);
      await auditar(usuario.id, "ATIVAR");
    }
    return usuario;
  });

  const horas = horasDoLink(admin.pendente);
  return { link: await links.criar(admin.id, horas), horas };
}
