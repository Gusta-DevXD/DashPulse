import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { aguardarTarefas } from "../../src/shared/tarefas/segundo-plano.js";
import { criarUsuario, limparBanco, logar, SENHA, subirApi, tokenDoEmail, type Api } from "./ajuda.js";

let api: Api;
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
});
afterEach(() => api.fechar());
after(() => pool.end());

const post = (caminho: string, corpo: unknown, token?: string) =>
  api.pedir(`/api/auth/${caminho}`, { metodo: "POST", corpo, ...(token ? { token } : {}) });
const esqueci = (email: string) => post("esqueci-senha", { email });
const definir = (token: string, novaSenha = "senha-nova-1") => post("definir-senha", { token, novaSenha });
const entrar = (email: string, senha: string) => post("login", { email, senha });
const eu = (token: string) => api.pedir("/api/auth/me", { token });

describe("esqueci a senha", () => {
  it("envia o link e responde igual para e-mail que não existe ou está inativo", async () => {
    const { email } = await criarUsuario("RH");
    const inativo = await criarUsuario("GESTOR", { ativo: false });

    const respostas = [await esqueci("ninguem@empresa.com"), await esqueci(inativo.email), await esqueci(email)];

    for (const r of respostas) assert.deepEqual([r.status, r.corpo], [200, { ok: true, data: null }]);
    await tokenDoEmail(api);
    assert.equal(api.emails.length, 1);
    assert.equal(api.emails[0]!.para, email);
    assert.match(api.emails[0]!.texto, /http:\/\/localhost:5173\/definir-senha#token=/);
  });

  it("limita a 3 pedidos por conta", async () => {
    for (let i = 0; i < 3; i++) assert.equal((await esqueci("a@empresa.com")).status, 200);
    assert.equal((await esqueci("a@empresa.com")).status, 429);
  });

  it("dá 48 horas a quem ainda não criou a senha e 1 hora aos demais", async () => {
    const convidado = await criarUsuario("RH");
    await pool.query(`UPDATE "Usuario" SET "senhaHash" = NULL WHERE id = $1`, [convidado.id]);
    const antigo = await criarUsuario("GESTOR");

    await esqueci(convidado.email);
    await tokenDoEmail(api, 1);
    await esqueci(antigo.email);
    await tokenDoEmail(api, 2);

    const { rows } = await pool.query<{ expiraEm: Date }>(`SELECT "expiraEm" FROM "TokenSenha" ORDER BY "usuarioId"`);
    const horas = rows.map((r) => Math.round((r.expiraEm.getTime() - Date.now()) / 3_600_000));
    assert.deepEqual(horas, [48, 1]);
    assert.match(api.emails[0]!.texto, /vale por 48 horas/);
    assert.match(api.emails[1]!.texto, /vale por 1 hora /);
  });

  it("envia até 5 links por conta em 24 horas, sem avisar e sem mexer no link que já existe", async () => {
    const { id, email } = await criarUsuario("RH");
    await esqueci(email);
    const link = await tokenDoEmail(api);
    // Os outros 4 pedidos do dia entram direto no banco, por causa do limite de 15 minutos
    await pool.query(
      `INSERT INTO "LogAuditoria" ("usuarioId", acao, entidade, "entidadeId")
       SELECT $1, 'PEDIR_SENHA', 'Usuario', $1 FROM generate_series(1, 4)`,
      [id],
    );

    const recusado = await esqueci(email);
    await aguardarTarefas();
    assert.deepEqual([recusado.status, recusado.corpo], [200, { ok: true, data: null }]);
    assert.equal(api.emails.length, 1);
    assert.equal((await definir(link)).status, 204);

    // Passadas as 24 horas, volta a enviar
    await pool.query(`UPDATE "LogAuditoria" SET "criadoEm" = "criadoEm" - interval '25 hours'`);
    await esqueci(email);
    await aguardarTarefas();
    assert.equal(api.emails.length, 2);
  });
});

describe("definir a senha pelo link", () => {
  it("troca a senha, derruba as sessões e só vale uma vez", async () => {
    const { email, token } = await logar(api, "RH");
    await esqueci(email);
    const link = await tokenDoEmail(api);

    assert.equal((await definir(link)).status, 204);

    assert.equal((await eu(token)).status, 401);
    assert.equal((await entrar(email, SENHA)).status, 401);
    assert.equal((await entrar(email, "senha-nova-1")).status, 200);
    assert.equal((await definir(link, "outra-senha-2")).status, 400);
  });

  it("recusa link vencido, substituído ou de usuário desativado depois", async () => {
    const { id, email } = await criarUsuario("RH");
    await esqueci(email);
    const antigo = await tokenDoEmail(api, 1);
    await esqueci(email);
    const novo = await tokenDoEmail(api, 2);
    assert.equal((await definir(antigo)).status, 400);

    await pool.query(`UPDATE "Usuario" SET ativo = false WHERE id = $1`, [id]);
    assert.equal((await definir(novo)).status, 400);

    await pool.query(`UPDATE "Usuario" SET ativo = true WHERE id = $1`, [id]);
    await pool.query(`UPDATE "TokenSenha" SET "expiraEm" = $1`, [new Date(Date.now() - 1000)]);
    assert.equal((await definir(novo)).status, 400);
  });

  it("recusa senha curta ou longa demais sem gastar o link", async () => {
    const { email } = await criarUsuario("RH");
    await esqueci(email);
    const link = await tokenDoEmail(api);

    assert.equal((await definir(link, "1234567")).status, 400);
    assert.equal((await definir(link, "á".repeat(37))).status, 400); // 74 bytes
    assert.equal((await definir(link)).status, 204);
  });

  it("não deixa entrar quem ainda não criou a senha", async () => {
    const { id, email } = await criarUsuario("RH");
    await pool.query(`UPDATE "Usuario" SET "senhaHash" = NULL WHERE id = $1`, [id]);

    assert.equal((await entrar(email, "senha-ficticia")).status, 401);
  });
});

describe("trocar a própria senha", () => {
  it("mantém esta sessão e derruba as anteriores", async () => {
    const { email, token, cookie } = await logar(api, "FUNCIONARIO");

    const r = await post("senha", { senhaAtual: SENHA, novaSenha: "senha-nova-1" }, token);

    assert.equal(r.status, 200);
    assert.equal((await eu(r.corpo.data.accessToken)).status, 200);
    assert.equal((await eu(token)).status, 401);
    assert.equal((await api.pedir("/api/auth/refresh", { metodo: "POST", cookie })).status, 401);
    assert.equal((await api.pedir("/api/auth/refresh", { metodo: "POST", cookie: r.cookie })).status, 200);
    assert.equal((await entrar(email, "senha-nova-1")).status, 200);
  });

  it("exige login, a senha atual certa e uma senha diferente", async () => {
    const { token } = await logar(api, "RH");
    const trocar = (senhaAtual: string, novaSenha: string) => post("senha", { senhaAtual, novaSenha }, token);

    assert.equal((await post("senha", { senhaAtual: SENHA, novaSenha: "senha-nova-1" })).status, 401);
    assert.equal((await trocar("errada-123", "senha-nova-1")).status, 400);
    assert.equal((await trocar(SENHA, SENHA)).status, 400);
    assert.equal((await eu(token)).status, 200);
  });

  it("grava quem fez, sem senha nem token na auditoria", async () => {
    const { token } = await logar(api, "RH");
    await post("senha", { senhaAtual: SENHA, novaSenha: "senha-nova-1" }, token);

    const { rows } = await pool.query(`SELECT acao, detalhes FROM "LogAuditoria" WHERE acao = 'TROCAR_SENHA'`);
    assert.equal(rows.length, 1);
    assert.deepEqual(Object.keys(rows[0]!.detalhes), ["ip"]);
  });
});
