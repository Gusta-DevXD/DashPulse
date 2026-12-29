import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { SessaoRepository } from "../../src/modules/auth/repositories/sessao.repository.js";
import { pool } from "../../src/shared/database/pool.js";
import { aguardarTarefas } from "../../src/shared/tarefas/segundo-plano.js";
import { criarUsuario, entrar as entrarCompleto, limparBanco, logar, PERFIS, SENHA, subirApi, type Api } from "./ajuda.js";

let api: Api;
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
});
afterEach(() => api.fechar());
after(() => pool.end());

const entrar = (email: string, senha = SENHA, headers: Record<string, string> = {}) =>
  api.pedir("/api/auth/login", { metodo: "POST", corpo: { email, senha }, headers });
const renovar = (cookie?: string) => api.pedir("/api/auth/refresh", { metodo: "POST", cookie });
const eu = (token: string) => api.pedir("/api/auth/me", { token });

const auditoria = async () =>
  (await pool.query<{ acao: string; detalhes: unknown }>(`SELECT acao, detalhes FROM "LogAuditoria" ORDER BY id`)).rows;

// Finge que o token foi gasto há alguns segundos, sem esperar
const envelhecerUso = (segundos: number) =>
  pool.query(`UPDATE "SessaoRefresh" SET "usadoEm" = $1 WHERE "usadoEm" IS NOT NULL`, [
    new Date(Date.now() - segundos * 1000),
  ]);

describe("aplicação", () => {
  it("responde /saude com o banco no ar, sem cache", async () => {
    const r = await api.pedir("/saude");

    assert.equal(r.status, 200);
    assert.deepEqual(r.corpo, { ok: true });
    assert.equal(r.headers.get("cache-control"), "no-store");
    assert.equal(r.headers.get("x-powered-by"), null);
  });

  it("pergunta ao banco uma vez só quando /saude recebe muitos pedidos", async (t) => {
    const consulta = t.mock.method(pool, "query");
    const respostas = await Promise.all(Array.from({ length: 20 }, () => api.pedir("/saude")));

    assert.ok(respostas.every((r) => r.status === 200));
    assert.equal(consulta.mock.callCount(), 1);
  });

  it("volta a responder ok quando o banco volta", async (t) => {
    const consulta = t.mock.method(pool, "query", async () => { throw new Error("banco fora"); });
    assert.equal((await api.pedir("/saude")).status, 503);

    consulta.mock.restore();
    t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 6000 });
    assert.equal((await api.pedir("/saude")).status, 200);
  });

  it("limita os pedidos por IP em toda a API, sem travar os outros nem o /saude", async () => {
    const limitada = await subirApi({ limitePorMinuto: 3 });
    const pedir = (caminho: string, ip: string) => limitada.pedir(caminho, { headers: { "X-Forwarded-For": ip } });
    try {
      for (let i = 0; i < 3; i++) assert.equal((await pedir("/api/cargos", "10.0.0.1")).status, 401);

      const recusado = await pedir("/api/usuarios", "10.0.0.1");
      assert.equal(recusado.status, 429);
      assert.deepEqual(recusado.corpo, { ok: false, error: "Muitos pedidos seguidos. Aguarde um minuto e tente de novo." });
      assert.equal((await pedir("/api/cargos", "10.0.0.2")).status, 401);
      assert.equal((await pedir("/saude", "10.0.0.1")).status, 200);
    } finally {
      limitada.fechar();
    }
  });

  it("responde rota inexistente e JSON quebrado no formato da API", async () => {
    const nada = await api.pedir("/api/nada");
    assert.equal(nada.status, 404);
    assert.deepEqual(nada.corpo, { ok: false, error: "Rota não encontrada." });

    const quebrado = await api.pedir("/api/auth/login", { metodo: "POST", corpo: "{" });
    assert.equal(quebrado.status, 400);
    assert.deepEqual(quebrado.corpo, { ok: false, error: "JSON inválido." });
  });
});

describe("login", () => {
  it("devolve o token no corpo e o refresh token só no cookie", async () => {
    const { id, email } = await criarUsuario("GESTOR");
    const r = await entrar(email);

    assert.equal(r.status, 200);
    assert.deepEqual(r.corpo.data.usuario, { id, email, perfil: "GESTOR" });
    assert.equal("refreshToken" in r.corpo.data, false);
    for (const atributo of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/api/auth", "Max-Age=604800"]) {
      assert.ok(r.setCookie.includes(atributo), atributo);
    }

    const { rows } = await pool.query<{ tokenHash: string }>(`SELECT "tokenHash" FROM "SessaoRefresh"`);
    assert.notEqual(rows[0]!.tokenHash, r.cookie.replace("refreshToken=", ""));
    assert.deepEqual(await auditoria(), [{ acao: "LOGIN", detalhes: { ip: "127.0.0.1" } }]);
  });

  it("recusa senha errada, e-mail desconhecido e usuário inativo, sem dar cookie", async () => {
    const ativo = await criarUsuario("RH");
    const inativo = await criarUsuario("GESTOR", { ativo: false });

    const errada = await entrar(ativo.email, "errada1");
    await aguardarTarefas(); // a falha é gravada depois da resposta
    const desconhecido = await entrar("ninguem@empresa.com");
    const desativado = await entrar(inativo.email);
    await aguardarTarefas();

    for (const r of [errada, desconhecido, desativado]) {
      assert.equal(r.status, 401);
      assert.equal(r.setCookie, "");
    }
    assert.equal(errada.corpo.error, desconhecido.corpo.error);
    assert.match(desativado.corpo.error, /inativo/);
    assert.deepEqual(await auditoria(), [
      { acao: "LOGIN_FALHOU", detalhes: { ip: "127.0.0.1", motivo: "SENHA" } },
      { acao: "LOGIN_FALHOU", detalhes: { ip: "127.0.0.1", motivo: "INATIVO" } },
    ]);
  });
});

describe("sessão", () => {
  it("guarda o dia do login ao renovar e encerra a sessão em 30 dias", async () => {
    const { cookie } = await logar(api, "RH");
    await pool.query(`UPDATE "SessaoRefresh" SET "iniciadaEm" = $1`, [new Date(Date.now() - 29 * 86_400_000)]);

    const renovada = await renovar(cookie);
    assert.equal(renovada.status, 200);
    const { rows } = await pool.query<{ horas: number }>(
      `SELECT round(extract(epoch FROM "expiraEm" - "iniciadaEm") / 3600)::int AS horas FROM "SessaoRefresh" WHERE "usadoEm" IS NULL`,
    );
    assert.deepEqual(rows, [{ horas: 30 * 24 }]);
  });

  it("/me exige um token válido", async () => {
    const { id, email, token } = await logar(api, "FINANCEIRO");

    assert.equal((await api.pedir("/api/auth/me")).status, 401);
    assert.equal((await eu("abc")).status, 401);
    assert.deepEqual((await eu(token)).corpo.data, { id, email, perfil: "FINANCEIRO" });
  });

  it("renovar troca o cookie, e o token novo funciona", async () => {
    const sessao = await logar(api);
    const r = await renovar(sessao.cookie);

    assert.equal(r.status, 200);
    assert.notEqual(r.cookie, sessao.cookie);
    assert.equal((await eu(r.corpo.data.accessToken)).status, 200);
    assert.equal((await renovar(r.cookie)).status, 200);
  });

  it("recusa cookie ausente, inventado ou em formato de objeto, sem apagar o cookie", async () => {
    const objeto = `refreshToken=${encodeURIComponent('j:{"a":1}')}`;

    for (const cookie of [undefined, "refreshToken=inventado", objeto]) {
      const r = await renovar(cookie);
      assert.equal(r.status, 401);
      assert.equal(r.setCookie, "");
    }
  });

  it("recusa sessão vencida e usuário desativado", async () => {
    const vencida = await logar(api, "RH");
    await pool.query(`UPDATE "SessaoRefresh" SET "expiraEm" = now() - interval '1 second'`);
    assert.equal((await renovar(vencida.cookie)).status, 401);

    const desativado = await logar(api, "GESTOR");
    await pool.query(`UPDATE "Usuario" SET ativo = false WHERE id = $1`, [desativado.id]);
    assert.equal((await renovar(desativado.cookie)).status, 401);
    assert.equal((await eu(desativado.token)).status, 401);
  });

  it("duas renovações ao mesmo tempo: só uma vence", async () => {
    const { cookie } = await logar(api);
    const respostas = await Promise.all([renovar(cookie), renovar(cookie)]);

    assert.deepEqual(respostas.map((r) => r.status).sort(), [200, 401]);
    const vencedora = respostas.find((r) => r.status === 200)!;
    assert.equal((await renovar(vencedora.cookie)).status, 200);
  });

  // Vai direto no repositório: pela API, a segunda renovação costuma parar antes deste SQL
  it("o banco só deixa gastar cada sessão uma vez", async () => {
    const { id: usuarioId } = await logar(api);
    const { rows } = await pool.query<{ id: number }>(`SELECT id FROM "SessaoRefresh"`);
    const repositorio = new SessaoRepository();
    const nova = (tokenHash: string) => ({ usuarioId, tokenHash, versaoSessao: 0, expiraEm: new Date(Date.now() + 60_000), iniciadaEm: new Date() });

    assert.equal(await repositorio.rotacionar(rows[0]!.id, nova("primeira")), true);
    assert.equal(await repositorio.rotacionar(rows[0]!.id, nova("segunda")), false);
  });

  it("reuso dentro de 10s: só 401, a sessão continua", async () => {
    const sessao = await logar(api);
    const nova = await renovar(sessao.cookie);
    await envelhecerUso(9);

    assert.equal((await renovar(sessao.cookie)).status, 401);
    assert.equal((await renovar(nova.cookie)).status, 200);
  });

  it("reuso depois de 10s derruba a sessão e o token de acesso", async () => {
    const sessao = await logar(api);
    const nova = await renovar(sessao.cookie);
    await envelhecerUso(11);

    assert.equal((await renovar(sessao.cookie)).status, 401);
    assert.equal((await renovar(nova.cookie)).status, 401);
    assert.equal((await eu(sessao.token)).status, 401);
    assert.equal((await auditoria()).filter((a) => a.acao === "TOKEN_REUTILIZADO").length, 1);
  });

  it("logout apaga o cookie e derruba todos os dispositivos", async () => {
    const celular = await logar(api, "RH");
    const computador = await entrarCompleto(api, celular.email);

    const r = await api.pedir("/api/auth/logout", { metodo: "POST", token: celular.token });
    assert.equal(r.status, 204);
    assert.ok(r.setCookie.startsWith("refreshToken=;"));
    assert.ok(r.setCookie.includes("Expires=Thu, 01 Jan 1970"));

    for (const cookie of [celular.cookie, computador.cookie]) {
      assert.equal((await renovar(cookie)).status, 401);
    }
    for (const token of [celular.token, computador.corpo.data.accessToken]) {
      assert.equal((await eu(token)).status, 401);
    }
    assert.equal((await auditoria()).at(-1)!.acao, "LOGOUT");
  });
});

describe("limite de tentativas", () => {
  it("bloqueia a conta naquele IP depois de 5 logins errados; os certos não contam", async () => {
    const { email } = await criarUsuario("GESTOR");

    for (let i = 0; i < 6; i++) assert.equal((await entrar(email)).status, 200);
    for (let i = 0; i < 5; i++) assert.equal((await entrar(email, "errada1")).status, 401);
    assert.equal((await entrar(email)).status, 429); // nem a senha certa passa
  });

  it("muita gente entrando junto do mesmo IP não trava o escritório", async () => {
    const pessoas = [];
    for (const perfil of PERFIS) pessoas.push(await criarUsuario(perfil));

    // Quinze logins certos ao mesmo tempo, três por conta
    const juntos = await Promise.all([...pessoas, ...pessoas, ...pessoas].map((p) => entrar(p.email)));
    assert.deepEqual(juntos.map((r) => r.status), Array(15).fill(200));
  });

  it("o login recusado por excesso não conta: a vaga volta quando os outros terminam", async () => {
    const { email } = await criarUsuario("GESTOR");

    const juntos = await Promise.all(Array.from({ length: 12 }, () => entrar(email)));
    assert.ok(juntos.some((r) => r.status === 429)); // passou do limite de 5 por vez
    assert.equal((await entrar(email)).status, 200);
  });

  it("quem erra a senha não bloqueia os colegas do mesmo IP", async () => {
    const esquecido = await criarUsuario("RH");
    const colega = await criarUsuario("GESTOR");

    for (let i = 0; i < 5; i++) assert.equal((await entrar(esquecido.email, "errada1")).status, 401);
    assert.equal((await entrar(esquecido.email)).status, 429);
    assert.equal((await entrar(colega.email)).status, 200);
  });

  it("bloqueia o IP que testa senhas em muitas contas", async () => {
    const { email } = await criarUsuario();

    for (let i = 0; i < 30; i++) assert.equal((await entrar(`pessoa${i}@empresa.com`, "errada1")).status, 401);
    // Insistir não soma, mas também não libera
    for (let i = 0; i < 3; i++) assert.equal((await entrar(email)).status, 429);
  });
  it("bloqueia a conta atacada a partir de vários IPs, sem bloquear as outras", async () => {
    const atacada = await criarUsuario("RH");
    const outra = await criarUsuario("GESTOR");
    const de = (ip: string) => ({ "X-Forwarded-For": ip });

    for (let i = 1; i <= 20; i++) {
      assert.equal((await entrar(atacada.email, "errada1", de(`10.0.0.${i}`))).status, 401);
    }
    assert.equal((await entrar(atacada.email, SENHA, de("10.0.1.1"))).status, 429);
    assert.equal((await entrar(outra.email, SENHA, de("10.0.1.1"))).status, 200);
  });

  it("limita a 30 as renovações que falham", async () => {
    const inventado = "refreshToken=inventado";
    for (let i = 0; i < 30; i++) assert.equal((await renovar(inventado)).status, 401);
    assert.equal((await renovar(inventado)).status, 429);
  });

  it("não conta quem chega sem cookie, como na primeira visita ao site", async () => {
    for (let i = 0; i < 31; i++) assert.equal((await renovar()).status, 401);
  });
});
