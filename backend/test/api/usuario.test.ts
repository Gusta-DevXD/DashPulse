import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { env } from "../../src/config/env.js";
import { LinkSenha } from "../../src/modules/auth/providers/link-senha.provider.js";
import { RefreshTokenProvider } from "../../src/modules/auth/providers/refresh-token.provider.js";
import { SenhaRepository } from "../../src/modules/auth/repositories/senha.repository.js";
import { prepararAdmin } from "../../src/modules/usuario/services/primeiro-admin.js";
import { pool } from "../../src/shared/database/pool.js";
import { aguardarTarefas } from "../../src/shared/tarefas/segundo-plano.js";
import {
  auditoriaDe, criar, criarUsuario, dadosCargo, dadosColaborador, limparBanco,
  logar, PERFIS, SENHA, subirApi, tokenDoEmail, type Api,
} from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api, "ADMIN");
});
afterEach(() => api.fechar());
after(() => pool.end());

const pedir = (caminho: string, metodo = "GET", corpo?: unknown, token = admin.token) =>
  api.pedir(`/api/usuarios${caminho}`, { metodo, corpo, token });
const novo = (troca: object = {}) => ({ email: "maria@empresa.com", perfil: "RH", ...troca });
const definir = (token: string, novaSenha = "senha-nova-1") =>
  api.pedir("/api/auth/definir-senha", { metodo: "POST", corpo: { token, novaSenha } });
const entrar = (email: string, senha: string) => api.pedir("/api/auth/login", { metodo: "POST", corpo: { email, senha } });
const eu = (token: string) => api.pedir("/api/auth/me", { token });

async function colaborador() {
  const cargo = await criar(api, admin.token, "/api/cargos", dadosCargo());
  return criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargo.id));
}

describe("usuários: acesso", () => {
  it("só o ADMIN usa as rotas", async () => {
    const rotas = [
      ["GET", ""], ["GET", "/1"], ["POST", ""], ["PUT", "/1"],
      ["PATCH", "/1/status"], ["POST", "/1/convite"], ["GET", "/1/acessos"],
    ] as const;
    for (const [metodo, caminho] of rotas) {
      assert.equal((await api.pedir(`/api/usuarios${caminho}`, { metodo })).status, 401);
    }
    for (const perfil of PERFIS.filter((p) => p !== "ADMIN")) {
      const { token } = await logar(api, perfil);
      for (const [metodo, caminho] of rotas) assert.equal((await pedir(caminho, metodo, undefined, token)).status, 403);
    }
  });
});

describe("usuários: cadastro e convite", () => {
  it("cria sem senha, liga ao colaborador e a pessoa entra pelo link", async () => {
    const { id: colaboradorId, nome } = await colaborador();

    const r = await pedir("", "POST", novo({ email: " Maria@Empresa.com ", colaboradorId }));

    assert.equal(r.status, 201, r.corpo.error);
    assert.equal(r.corpo.data.email, "maria@empresa.com");
    assert.equal(r.corpo.data.convitePendente, true);
    assert.equal(r.corpo.data.conviteEnviado, true);
    assert.deepEqual(r.corpo.data.colaborador, { id: colaboradorId, nome });
    assert.equal("senhaHash" in r.corpo.data, false);
    assert.match(api.emails[0]!.texto, /48 horas/);

    assert.equal((await definir(await tokenDoEmail(api))).status, 204);
    assert.equal((await entrar("maria@empresa.com", "senha-nova-1")).status, 200);
    assert.equal((await pedir(`/${r.corpo.data.id}`)).corpo.data.convitePendente, false);
  });

  it("recusa e-mail repetido e colaborador inexistente ou já ligado, sem gravar", async () => {
    const { id: colaboradorId } = await colaborador();
    assert.equal((await pedir("", "POST", novo({ colaboradorId }))).status, 201);

    assert.equal((await pedir("", "POST", novo())).status, 409);
    assert.equal((await pedir("", "POST", novo({ email: "b@empresa.com", colaboradorId }))).status, 409);
    assert.equal((await pedir("", "POST", novo({ email: "c@empresa.com", colaboradorId: 999 }))).status, 400);
    assert.equal((await pedir("", "POST", novo({ perfil: "CHEFE" }))).status, 400);
    assert.equal((await pedir("")).corpo.data.total, 2);
  });

  it("reenvia o link, que invalida o anterior; inativo não recebe", async () => {
    const { id } = (await pedir("", "POST", novo())).corpo.data;
    const antigo = await tokenDoEmail(api, 1);

    assert.equal((await pedir(`/${id}/convite`, "POST")).status, 204);
    assert.equal((await definir(antigo)).status, 400);
    const atual = await tokenDoEmail(api, 2);

    await pedir(`/${id}/status`, "PATCH", { ativo: false });
    assert.equal((await definir(atual)).status, 400);
    assert.equal((await pedir(`/${id}/convite`, "POST")).status, 409);
  });
});

describe("usuários: edição e status", () => {
  it("mudar o perfil derruba as sessões; mudar só o vínculo, não", async () => {
    const rh = await logar(api, "RH");
    const { id: colaboradorId } = await colaborador();

    assert.equal((await pedir(`/${rh.id}`, "PUT", { email: rh.email, perfil: "RH", colaboradorId })).status, 200);
    assert.equal((await eu(rh.token)).status, 200);

    const r = await pedir(`/${rh.id}`, "PUT", { email: rh.email, perfil: "GESTOR" });
    assert.equal(r.corpo.data.colaborador, null);
    assert.equal((await eu(rh.token)).status, 401);
  });

  it("desativar derruba as sessões e impede o login", async () => {
    const rh = await logar(api, "RH");

    assert.equal((await pedir(`/${rh.id}/status`, "PATCH", { ativo: false })).status, 200);

    assert.equal((await eu(rh.token)).status, 401);
    assert.equal((await entrar(rh.email, SENHA)).status, 401);
  });

  it("não deixa o admin desativar nem rebaixar a si mesmo", async () => {
    assert.equal((await pedir(`/${admin.id}/status`, "PATCH", { ativo: false })).status, 409);
    assert.equal((await pedir(`/${admin.id}`, "PUT", { email: admin.email, perfil: "RH" })).status, 409);
    assert.equal((await eu(admin.token)).status, 200);
  });

  it("dois admins não conseguem desativar um ao outro ao mesmo tempo", async () => {
    const outro = (await pedir("", "POST", novo({ perfil: "ADMIN" }))).corpo.data;
    await definir(await tokenDoEmail(api));
    const tokenDoOutro = (await entrar(outro.email, "senha-nova-1")).corpo.data.accessToken;

    await Promise.all([
      pedir(`/${outro.id}/status`, "PATCH", { ativo: false }),
      pedir(`/${admin.id}/status`, "PATCH", { ativo: false }, tokenDoOutro),
    ]);

    const { rows } = await pool.query(`SELECT count(*)::int AS total FROM "Usuario" WHERE perfil = 'ADMIN' AND ativo`);
    assert.equal(rows[0]!.total, 1);
  });

  it("responde 404 para quem não existe", async () => {
    assert.equal((await pedir("/999")).status, 404);
    assert.equal((await pedir("/999", "PUT", novo())).status, 404);
    assert.equal((await pedir("/999/status", "PATCH", { ativo: true })).status, 404);
    assert.equal((await pedir("/999/acessos")).status, 404);
  });

  it("registra na auditoria quem fez e como estava antes", async () => {
    const { id } = (await pedir("", "POST", novo())).corpo.data;
    await pedir(`/${id}`, "PUT", novo({ perfil: "GESTOR" }));
    await pedir(`/${id}/status`, "PATCH", { ativo: false });

    const registros = (await auditoriaDe("Usuario")).filter((r) => r.entidadeId === id);

    assert.deepEqual(registros.map((r) => r.acao), ["CRIAR", "ENVIAR_CONVITE", "EDITAR", "DESATIVAR"]);
    assert.ok(registros.every((r) => r.usuarioId === admin.id));
    assert.equal(registros[2]!.detalhes.anterior.perfil, "RH");
  });
});

describe("usuários: histórico de acessos", () => {
  it("lista do mais novo para o mais antigo, com o motivo da falha", async () => {
    const rh = await logar(api, "RH");
    await entrar(rh.email, "errada-123");
    await aguardarTarefas(); // a falha é gravada depois da resposta

    const { data } = (await pedir(`/${rh.id}/acessos?porPagina=1`)).corpo;

    assert.equal(data.total, 2);
    assert.equal(data.itens[0].acao, "LOGIN_FALHOU");
    assert.equal(data.itens[0].motivo, "SENHA");
    assert.ok(data.itens[0].ip);
  });
});

describe("comando do primeiro admin", () => {
  const links = new LinkSenha(new SenhaRepository(), new RefreshTokenProvider(), env.APP_URL);
  const tokenDe = (link: string) => link.split("#token=")[1]!;

  it("cria o admin, e o link funciona", async () => {
    const { link, horas } = await prepararAdmin("Dono@Empresa.com", links);

    assert.equal(horas, 48);
    assert.equal((await definir(tokenDe(link))).status, 204);
    assert.equal((await entrar("dono@empresa.com", "senha-nova-1")).corpo.data.usuario.perfil, "ADMIN");
  });

  it("reativa um admin desativado e dá um link de redefinição", async () => {
    await pool.query(`UPDATE "Usuario" SET ativo = false WHERE id = $1`, [admin.id]);

    const { link, horas } = await prepararAdmin(admin.email, links);

    assert.equal(horas, 1);
    assert.equal((await definir(tokenDe(link))).status, 204);
  });

  it("recusa e-mail inválido ou de quem não é ADMIN", async () => {
    const rh = await criarUsuario("RH");
    await assert.rejects(prepararAdmin("sem-arroba", links), /e-mail válido/);
    await assert.rejects(prepararAdmin(rh.email, links), /não é ADMIN/);
  });
});
