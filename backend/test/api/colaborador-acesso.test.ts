import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { auditoriaDe, criar, criarUsuario, dadosCargo, dadosColaborador, limparBanco, logar, mudarStatus, SENHA, subirApi, type Api } from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let cargoId: number;
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  cargoId = (await criar(api, admin.token, "/api/cargos", dadosCargo())).id;
});
afterEach(() => api.fechar());
after(() => pool.end());

const colaboradorDe = async (usuarioId: number, troca: object = {}) => {
  const { id } = await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, troca));
  await pool.query(`UPDATE "Colaborador" SET "usuarioId" = $2 WHERE id = $1`, [id, usuarioId]);
  return id as number;
};
const usuarioAtivo = async (id: number) =>
  (await pool.query<{ ativo: boolean }>(`SELECT ativo FROM "Usuario" WHERE id = $1`, [id])).rows[0]!.ativo;
const entrar = (email: string) => api.pedir("/api/auth/login", { metodo: "POST", corpo: { email, senha: SENHA } });

describe("desativar colaborador bloqueia o login", () => {
  it("derruba a sessão, apaga o link, recusa o login e audita; reativar não devolve o acesso", async () => {
    const funcionario = await logar(api, "FUNCIONARIO");
    const ana = await colaboradorDe(funcionario.id);
    await pool.query(`INSERT INTO "TokenSenha" ("usuarioId", "tokenHash", "expiraEm") VALUES ($1, 'x', now() + interval '1 day')`, [funcionario.id]);

    assert.equal((await mudarStatus(api, admin.token, ana, false)).status, 200);

    assert.equal((await api.pedir("/api/auth/me", { token: funcionario.token })).status, 401);
    assert.equal((await api.pedir("/api/auth/refresh", { metodo: "POST", cookie: funcionario.cookie })).status, 401);
    assert.equal((await entrar(funcionario.email)).corpo.error, "Usuário inativo. Entre em contato com o administrador.");
    assert.equal((await pool.query(`SELECT 1 FROM "TokenSenha" WHERE "usuarioId" = $1`, [funcionario.id])).rowCount, 0);
    // Fora os logins, o único registro no usuário é o bloqueio
    const registros = (await auditoriaDe("Usuario")).filter((r) => r.acao === "DESATIVAR");
    assert.deepEqual(registros.map((r) => [r.usuarioId, r.entidadeId, r.detalhes]), [
      [admin.id, funcionario.id, { origem: "colaborador", colaboradorId: ana }],
    ]);

    assert.equal((await mudarStatus(api, admin.token, ana, true)).status, 200);
    assert.equal(await usuarioAtivo(funcionario.id), false);
  });

  it("o RH bloqueia um funcionário, mas não um administrador", async () => {
    const rh = await logar(api, "RH");
    const funcionario = await criarUsuario("FUNCIONARIO");
    const ana = await colaboradorDe(funcionario.id);
    const bia = await colaboradorDe(admin.id, { nome: "Bia Lima", cpf: "11144477735" });

    assert.equal((await mudarStatus(api, rh.token, ana, false)).status, 200);
    assert.equal(await usuarioAtivo(funcionario.id), false);

    const r = await mudarStatus(api, rh.token, bia, false);
    assert.equal(r.status, 403);
    assert.equal(r.corpo.error, "Essa pessoa é administradora: só outro administrador pode desativar o cadastro.");
    // Recusa não grava nada
    assert.equal(await usuarioAtivo(admin.id), true);
    assert.equal((await api.pedir(`/api/colaboradores/${bia}`, { token: admin.token })).corpo.data.ativo, true);
  });

  it("ninguém desativa o próprio cadastro", async () => {
    const meu = await colaboradorDe(admin.id);
    const r = await mudarStatus(api, admin.token, meu, false);
    assert.equal(r.status, 409);
    assert.equal(r.corpo.error, "Você não pode desativar o seu próprio cadastro: isso bloquearia o seu acesso.");
    assert.equal(await usuarioAtivo(admin.id), true);
  });
});
