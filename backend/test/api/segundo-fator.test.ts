import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { env } from "../../src/config/env.js";
import { codigoDoAdmin } from "../../src/modules/auth/services/codigo-terminal.js";
import { pool } from "../../src/shared/database/pool.js";
import { auditoriaDe, codigoDoEmail, criarUsuario, entrar, limparBanco, logar, SENHA, subirApi, tokenDoEmail, type Api } from "./ajuda.js";

let api: Api;
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
});
afterEach(() => api.fechar());
after(() => pool.end());

type Resposta = Awaited<ReturnType<Api["pedir"]>>;
const post = (caminho: string, corpo: unknown, extra: { token?: string; cookie?: string } = {}) =>
  api.pedir(`/api/auth/${caminho}`, { metodo: "POST", corpo, ...extra });
const senhaCerta = (email: string, cookie?: string, senha = SENHA) => post("login", { email, senha }, cookie ? { cookie } : {});
const conferir = (desafio: string, codigo: string, lembrar?: boolean) => post("login/codigo", { desafio, codigo, lembrar });
const reenviar = (desafio: string) => post("login/reenviar", { desafio });
const errado = (codigo: string) => (codigo === "000000" ? "000001" : "000000");
const cookieDoAparelho = (r: Resposta) => r.headers.getSetCookie().find((c) => c.startsWith("aparelho_"));

// Senha certa: devolve o desafio e o código que chegou
async function comecar(email: string) {
  const r = await senhaCerta(email);
  assert.equal(r.corpo.data.etapa, "CODIGO", JSON.stringify(r.corpo));
  return { desafio: r.corpo.data.desafio as string, codigo: codigoDoEmail(api, email) };
}

// Entra marcando "lembrar deste aparelho" e devolve o cookie do aparelho
async function lembrarAparelho(email: string) {
  const { desafio, codigo } = await comecar(email);
  const r = await conferir(desafio, codigo, true);
  assert.equal(r.status, 200);
  return { cookie: cookieDoAparelho(r)!.split(";")[0]!, token: r.corpo.data.accessToken as string };
}
const pedeCodigo = async (email: string, cookie: string, senha = SENHA) =>
  (await senhaCerta(email, cookie, senha)).corpo.data?.etapa === "CODIGO";

const acoes = async () => (await auditoriaDe("Usuario")).map((r) => [r.acao, r.detalhes.motivo ?? r.detalhes.confirmacao ?? null]);

describe("código no login", () => {
  it("a senha certa não abre sessão: só o código abre", async () => {
    for (const perfil of ["ADMIN", "RH", "FINANCEIRO"] as const) {
      const { id, email } = await criarUsuario(perfil);
      const r = await senhaCerta(email);

      assert.equal(r.status, 200);
      assert.deepEqual(Object.keys(r.corpo.data).sort(), ["desafio", "enviado", "etapa"]);
      assert.equal(r.corpo.data.enviado, true);
      assert.equal(r.setCookie, "");
      // O desafio não vale como token de acesso
      assert.equal((await api.pedir("/api/auth/me", { token: r.corpo.data.desafio })).status, 401);

      const aberta = await conferir(r.corpo.data.desafio, codigoDoEmail(api, email));
      assert.equal(aberta.status, 200);
      assert.deepEqual(aberta.corpo.data.usuario, { id, email, perfil });
      assert.ok(aberta.cookie.startsWith("refreshToken="));
      assert.equal(cookieDoAparelho(aberta), undefined);
      assert.equal((await api.pedir("/api/auth/me", { token: aberta.corpo.data.accessToken })).status, 200);
    }
  });

  it("GESTOR e FUNCIONARIO entram direto", async () => {
    for (const perfil of ["GESTOR", "FUNCIONARIO"] as const) {
      const { email } = await criarUsuario(perfil);
      assert.ok((await senhaCerta(email)).corpo.data.accessToken);
    }
    assert.equal(api.emails.length, 0);
  });

  it("o código vale uma vez, mesmo em dois pedidos juntos", async () => {
    const { email } = await criarUsuario("RH");
    const { desafio, codigo } = await comecar(email);

    const juntos = await Promise.all([conferir(desafio, codigo), conferir(desafio, codigo)]);
    assert.deepEqual(juntos.map((r) => r.status).sort(), [200, 401]);
    assert.equal((await conferir(desafio, codigo)).status, 401);
  });

  it("não vale vencido, em outro login ou depois que a conta muda", async () => {
    const { id, email } = await criarUsuario("RH");
    const vencido = await comecar(email);
    await pool.query(`UPDATE "CodigoLogin" SET "expiraEm" = now() - interval '1 second'`);
    assert.equal((await conferir(vencido.desafio, vencido.codigo)).status, 401);
    assert.equal((await reenviar(vencido.desafio)).status, 401);

    const a = await comecar(email);
    const b = await comecar(email);
    if (a.codigo !== b.codigo) assert.equal((await conferir(a.desafio, b.codigo)).status, 400);

    await pool.query(`UPDATE "Usuario" SET "versaoSessao" = "versaoSessao" + 1 WHERE id = $1`, [id]);
    assert.equal((await conferir(a.desafio, a.codigo)).status, 401);

    const c = await comecar(email);
    await pool.query(`UPDATE "Usuario" SET ativo = false WHERE id = $1`, [id]);
    assert.equal((await conferir(c.desafio, c.codigo)).status, 401);
  });

  it("recusa dados malformados e aceita o código com espaço", async () => {
    const { email } = await criarUsuario("RH");
    const { desafio, codigo } = await comecar(email);

    for (const corpo of [undefined, {}, { desafio }, { desafio, codigo: "12345" }, { desafio, codigo: 123456 }, { desafio, codigo, lembrar: "sim" }]) {
      assert.equal((await post("login/codigo", corpo)).status, 400, JSON.stringify(corpo));
    }
    assert.equal((await conferir(desafio, `${codigo.slice(0, 3)} ${codigo.slice(3)}`)).status, 200);
  });

  it("não guarda o código no banco nem na auditoria", async () => {
    const { email } = await criarUsuario("RH");
    const { desafio, codigo } = await comecar(email);
    const { rows } = await pool.query(`SELECT "desafioHash", "codigoHash" FROM "CodigoLogin"`);
    assert.notEqual(rows[0].desafioHash, desafio);
    assert.match(rows[0].codigoHash, /^[0-9a-f]{64}$/);

    await conferir(desafio, errado(codigo));
    await conferir(desafio, codigo);
    assert.deepEqual(await acoes(), [["ENVIAR_CODIGO", null], ["LOGIN_FALHOU", "CODIGO"], ["LOGIN", "CODIGO"]]);
    assert.ok(!JSON.stringify(await auditoriaDe("Usuario")).includes(codigo));
  });
});

describe("limites do código", () => {
  it("o quinto erro encerra o login, e nem o código certo passa", async () => {
    const { email } = await criarUsuario("RH");
    const { desafio, codigo } = await comecar(email);

    for (let i = 0; i < 4; i++) assert.equal((await conferir(desafio, errado(codigo))).status, 400);
    assert.equal((await conferir(desafio, errado(codigo))).status, 401);
    assert.equal((await conferir(desafio, codigo)).status, 401);
    assert.equal((await reenviar(desafio)).status, 401);
  });

  it("erros simultâneos não passam do limite", async () => {
    const { email } = await criarUsuario("RH");
    const { desafio, codigo } = await comecar(email);
    const juntos = await Promise.all(Array.from({ length: 12 }, () => conferir(desafio, errado(codigo))));

    assert.equal(juntos.filter((r) => r.status === 400).length, 4);
    const { rows } = await pool.query(`SELECT tentativas FROM "CodigoLogin"`);
    assert.equal(rows[0].tentativas, 5);
  });

  it("reenviar troca o código e não devolve as chances", async () => {
    const { email } = await criarUsuario("RH");
    const { desafio, codigo } = await comecar(email);
    for (let i = 0; i < 4; i++) await conferir(desafio, errado(codigo));

    assert.deepEqual((await reenviar(desafio)).corpo, { ok: true, data: { enviado: true } });
    const novo = codigoDoEmail(api, email);
    if (novo !== codigo) assert.equal((await conferir(desafio, codigo)).status, 401); // era a quinta tentativa
    assert.equal((await conferir(desafio, novo)).status, novo === codigo ? 200 : 401);
  });

  it("limita os envios em 5 a cada 15 minutos, somando logins e reenvios", async () => {
    const { email } = await criarUsuario("RH");
    const { desafio } = await comecar(email);
    for (let i = 0; i < 2; i++) assert.equal((await reenviar(desafio)).status, 200);
    for (let i = 0; i < 2; i++) assert.equal((await senhaCerta(email)).status, 200);

    assert.equal((await reenviar(desafio)).status, 429);
    assert.equal((await senhaCerta(email)).status, 429);
    assert.equal(api.emails.length, 4); // o primeiro foi lido e retirado por comecar()

    await pool.query(`UPDATE "LogAuditoria" SET "criadoEm" = "criadoEm" - interval '16 minutes'`);
    assert.equal((await senhaCerta(email)).status, 200);
  });

  it("logins simultâneos não passam do limite de envios", async () => {
    const { email } = await criarUsuario("RH");
    await Promise.all(Array.from({ length: 5 }, () => senhaCerta(email)));
    await Promise.all(Array.from({ length: 5 }, () => senhaCerta(email)));
    assert.equal(api.emails.length, 5);
  });

  it("20 erros em 24 horas bloqueiam a conta; criar outra senha libera", async () => {
    const { id, email } = await criarUsuario("RH");
    const aberto = await comecar(email);
    await pool.query(
      `INSERT INTO "LogAuditoria" ("usuarioId", acao, entidade, "entidadeId", detalhes)
       SELECT $1, 'LOGIN_FALHOU', 'Usuario', $1, '{"motivo":"CODIGO"}' FROM generate_series(1, 20)`,
      [id],
    );
    assert.equal((await conferir(aberto.desafio, aberto.codigo)).status, 429);
    assert.equal((await senhaCerta(email)).status, 429);

    await post("esqueci-senha", { email });
    assert.equal((await post("definir-senha", { token: await tokenDoEmail(api), novaSenha: "senha-nova-1" })).status, 204);
    assert.equal((await entrar(api, email, "senha-nova-1")).status, 200);
  });
});

describe("falha no envio", () => {
  it("avisa, não gasta a tentativa de login e o comando do terminal resolve", async (t) => {
    t.mock.method(console, "error", () => {});
    const { email } = await criarUsuario("ADMIN");
    api.emails.push = () => { throw new Error("SMTP fora"); };

    const r = await senhaCerta(email);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.data.enviado, false);

    const codigo = await codigoDoAdmin(` ${email.toUpperCase()} `, env.JWT_SECRET);
    assert.equal((await conferir(r.corpo.data.desafio, codigo)).status, 200);
    assert.equal((await auditoriaDe("Usuario")).filter((a) => a.detalhes.origem === "terminal").length, 1);
  });

  it("o comando só serve para ADMIN com login em andamento", async () => {
    const admin = await criarUsuario("ADMIN");
    const rh = await criarUsuario("RH");
    await comecar(rh.email);

    await assert.rejects(codigoDoAdmin(rh.email, env.JWT_SECRET), /ADMIN ativo/);
    await assert.rejects(codigoDoAdmin("ninguem@empresa.com", env.JWT_SECRET), /ADMIN ativo/);
    await assert.rejects(codigoDoAdmin(admin.email, env.JWT_SECRET), /Nenhum login/);
  });
});

describe("lembrar deste aparelho", () => {
  it("dispensa o código por 30 dias, mas não a senha", async () => {
    const { id, email } = await criarUsuario("RH");
    const { desafio, codigo } = await comecar(email);
    const r = await conferir(desafio, codigo, true);
    const completo = cookieDoAparelho(r)!;
    for (const atributo of [`aparelho_${id}=`, "HttpOnly", "Secure", "SameSite=Strict", "Path=/api/auth", "Max-Age=2592000"]) {
      assert.ok(completo.includes(atributo), atributo);
    }
    const cookie = completo.split(";")[0]!;

    const direto = await senhaCerta(email, cookie);
    assert.ok(direto.corpo.data.accessToken);
    assert.equal((await senhaCerta(email, cookie, "errada-123")).status, 401);
    assert.deepEqual((await acoes()).filter(([acao]) => acao === "LOGIN"), [["LOGIN", "CODIGO"], ["LOGIN", "APARELHO"]]);

    const { rows } = await pool.query(`SELECT "tokenHash" FROM "AparelhoLembrado"`);
    assert.ok(!cookie.includes(rows[0].tokenHash));
    await pool.query(`UPDATE "AparelhoLembrado" SET "expiraEm" = now() - interval '1 second'`);
    assert.ok(await pedeCodigo(email, cookie));
  });

  it("o aparelho de uma pessoa não serve para outra", async () => {
    const rh = await criarUsuario("RH");
    const admin = await criarUsuario("ADMIN");
    const { cookie } = await lembrarAparelho(rh.email);
    const valor = cookie.split("=")[1]!;

    assert.ok(await pedeCodigo(admin.email, cookie));
    assert.ok(await pedeCodigo(admin.email, `aparelho_${admin.id}=${valor}`));
    assert.ok(await pedeCodigo(admin.email, `aparelho_${admin.id}=${encodeURIComponent('j:{"a":1}')}`));
  });

  it("sair não esquece o aparelho", async () => {
    const { email } = await criarUsuario("RH");
    const { cookie, token } = await lembrarAparelho(email);
    assert.equal((await post("logout", undefined, { token })).status, 204);
    assert.equal(await pedeCodigo(email, cookie), false);
  });

  it("guarda até 5 aparelhos por pessoa; o mais antigo sai", async () => {
    const { email } = await criarUsuario("RH");
    const cookies: string[] = [];
    for (let i = 0; i < 6; i++) {
      cookies.push((await lembrarAparelho(email)).cookie);
      // Afasta os envios, para o limite de 15 minutos não entrar no teste
      await pool.query(`UPDATE "LogAuditoria" SET "criadoEm" = "criadoEm" - interval '16 minutes'`);
    }
    assert.equal(await pedeCodigo(email, cookies[1]!), false);
    assert.ok(await pedeCodigo(email, cookies[0]!));
  });

  it("trocar ou redefinir a senha esquece os aparelhos", async () => {
    const { email } = await criarUsuario("RH");
    const primeiro = await lembrarAparelho(email);
    assert.equal((await post("senha", { senhaAtual: SENHA, novaSenha: "senha-nova-1" }, { token: primeiro.token })).status, 200);
    assert.ok(await pedeCodigo(email, primeiro.cookie, "senha-nova-1"));
    codigoDoEmail(api, email);

    await pool.query(`INSERT INTO "AparelhoLembrado" ("usuarioId", "tokenHash", "expiraEm") SELECT id, 'x', now() + interval '1 day' FROM "Usuario"`);
    await post("esqueci-senha", { email });
    await post("definir-senha", { token: await tokenDoEmail(api), novaSenha: "senha-nova-2" });
    assert.equal((await pool.query(`SELECT 1 FROM "AparelhoLembrado"`)).rowCount, 0);
  });

  it("mudar e-mail ou perfil, desativar e reusar token esquecem os aparelhos, só daquela pessoa", async () => {
    const admin = await logar(api, "ADMIN");
    const rh = await logar(api, "RH");
    const plantar = () =>
      pool.query(`INSERT INTO "AparelhoLembrado" ("usuarioId", "tokenHash", "expiraEm")
                  SELECT id, 'h' || id, now() + interval '1 day' FROM "Usuario" ON CONFLICT DO NOTHING`);
    const donos = async () => (await pool.query(`SELECT "usuarioId" FROM "AparelhoLembrado" ORDER BY 1`)).rows.map((r) => r.usuarioId);
    const editar = (corpo: object) => api.pedir(`/api/usuarios/${rh.id}`, { metodo: "PUT", token: admin.token, corpo });

    await plantar();
    assert.equal((await editar({ email: rh.email, perfil: "RH" })).status, 200);
    assert.deepEqual(await donos(), [admin.id, rh.id]); // nada mudou

    await editar({ email: "outro@empresa.com", perfil: "RH" });
    assert.deepEqual(await donos(), [admin.id]);

    await plantar();
    await editar({ email: "outro@empresa.com", perfil: "GESTOR" });
    assert.deepEqual(await donos(), [admin.id]);

    await plantar();
    await api.pedir(`/api/usuarios/${rh.id}/status`, { metodo: "PATCH", token: admin.token, corpo: { ativo: false } });
    assert.deepEqual(await donos(), [admin.id]);

    await post("refresh", undefined, { cookie: admin.cookie });
    await pool.query(`UPDATE "SessaoRefresh" SET "usadoEm" = now() - interval '11 seconds' WHERE "usadoEm" IS NOT NULL`);
    assert.equal((await post("refresh", undefined, { cookie: admin.cookie })).status, 401);
    assert.deepEqual(await donos(), []);
  });
});

describe("minha opção", () => {
  const ver = (token?: string) => api.pedir("/api/auth/segundo-fator", token ? { token } : {});
  const mudar = (token: string, corpo: unknown) => api.pedir("/api/auth/segundo-fator", { metodo: "PUT", token, corpo });

  it("GESTOR e FUNCIONARIO ligam e desligam com a senha", async () => {
    for (const perfil of ["GESTOR", "FUNCIONARIO"] as const) {
      const { email, token } = await logar(api, perfil);
      assert.deepEqual((await ver(token)).corpo.data, { obrigatorio: false, ativo: false });

      assert.equal((await mudar(token, { ativo: true, senhaAtual: "errada-123" })).status, 400);
      assert.equal((await mudar(token, { ativo: true })).status, 400);
      assert.deepEqual((await mudar(token, { ativo: true, senhaAtual: SENHA })).corpo.data, { obrigatorio: false, ativo: true });
      assert.equal((await senhaCerta(email)).corpo.data.etapa, "CODIGO");

      await mudar(token, { ativo: true, senhaAtual: SENHA }); // repetir não audita de novo
      assert.equal((await mudar(token, { ativo: false, senhaAtual: SENHA })).status, 200);
      assert.ok((await senhaCerta(email)).corpo.data.accessToken);
    }
    const mudancas = (await acoes()).map(([acao]) => acao).filter((acao) => acao.endsWith("SEGUNDO_FATOR"));
    assert.deepEqual(mudancas, ["ATIVAR_SEGUNDO_FATOR", "DESATIVAR_SEGUNDO_FATOR", "ATIVAR_SEGUNDO_FATOR", "DESATIVAR_SEGUNDO_FATOR"]);
  });

  it("os perfis obrigatórios não desligam, e sem login não há resposta", async () => {
    assert.equal((await ver()).status, 401);
    const { email, token } = await logar(api, "RH");
    assert.deepEqual((await ver(token)).corpo.data, { obrigatorio: true, ativo: true });
    assert.equal((await mudar(token, { ativo: false, senhaAtual: SENHA })).status, 409);
    assert.equal((await senhaCerta(email)).corpo.data.etapa, "CODIGO");
  });
});
