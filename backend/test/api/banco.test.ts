import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { hojeNoBrasil, somarDias } from "../../src/shared/regras/datas.js";
import { auditoriaDe, criar, dadosCargo, dadosColaborador, limparBanco, logar, PERFIS, subirApi, type Api } from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let colaboradorId: number;
const hoje = hojeNoBrasil();
const ontem = somarDias(hoje, -1);
const anteontem = somarDias(hoje, -2);

beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  const cargoId = (await criar(api, admin.token, "/api/cargos", dadosCargo())).id;
  colaboradorId = (await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId))).id;
  // Todos os dias com 8h: o resultado não depende do dia da semana em que o teste roda
  const horario = await criar(api, admin.token, "/api/horarios", {
    nome: "Todos os dias", domingo: 480, segunda: 480, terca: 480, quarta: 480, quinta: 480, sexta: 480, sabado: 480,
  });
  await api.pedir(`/api/horarios/colaborador/${colaboradorId}`, { metodo: "PUT", token: admin.token, corpo: { horarioId: horario.id } });
});
afterEach(() => api.fechar());
after(() => pool.end());

const inicio = (data: string, id = colaboradorId, token = admin.token) =>
  api.pedir(`/api/banco-horas/inicio/${id}`, { metodo: "PUT", token, corpo: { data } });
const lancar = (corpo: object, token = admin.token) =>
  api.pedir("/api/banco-horas/ajustes", { metodo: "POST", token, corpo: { colaboradorId, data: hoje, minutos: 60, tipo: "AJUSTE", motivo: "Pagamento de horas", ...corpo } });
const banco = (token = admin.token) => api.pedir(`/api/banco-horas?colaboradorId=${colaboradorId}`, { token });

describe("banco de horas: acesso", () => {
  it("todas as rotas exigem token", async () => {
    for (const [metodo, caminho] of [["GET", "/api/banco-horas"], ["GET", "/api/banco-horas/meu"], ["PUT", "/api/banco-horas/inicio/1"], ["GET", "/api/banco-horas/ajustes"], ["POST", "/api/banco-horas/ajustes"], ["DELETE", "/api/banco-horas/ajustes/1"]] as const) {
      assert.equal((await api.pedir(caminho, { metodo })).status, 401, `${metodo} ${caminho}`);
    }
  });

  it("consulta: ADMIN, RH e GESTOR; alteração e lançamentos: só ADMIN e RH", async () => {
    await inicio(anteontem);
    const consulta = { ADMIN: 200, RH: 200, GESTOR: 200, FINANCEIRO: 403, FUNCIONARIO: 403 };
    const altera = { ADMIN: 200, RH: 200, GESTOR: 403, FINANCEIRO: 403, FUNCIONARIO: 403 };
    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      assert.equal((await banco(token)).status, consulta[perfil], `consulta ${perfil}`);
      assert.equal((await inicio(anteontem, colaboradorId, token)).status, altera[perfil], `início ${perfil}`);
      assert.equal((await api.pedir(`/api/banco-horas/ajustes?colaboradorId=${colaboradorId}`, { token })).status, altera[perfil], `lista ${perfil}`);
    }
  });

  it("o funcionário vê só o próprio saldo", async () => {
    await inicio(anteontem);
    const func = await logar(api, "FUNCIONARIO");
    assert.equal((await api.pedir("/api/banco-horas/meu", { token: func.token })).status, 404); // sem colaborador ligado
    await pool.query(`UPDATE "Colaborador" SET "usuarioId" = $1 WHERE id = $2`, [func.id, colaboradorId]);
    const r = await api.pedir(`/api/banco-horas/meu?colaboradorId=999`, { token: func.token });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.data.colaborador.id, colaboradorId);
  });
});

describe("banco de horas: saldo", () => {
  it("sem início do controle responde 409", async () => {
    const r = await banco();
    assert.equal(r.status, 409);
    assert.match(r.corpo.error, /início/);
  });

  it("soma os dias fechados (faltas) e os ajustes; hoje não conta", async () => {
    assert.equal((await inicio(anteontem)).status, 200);
    // anteontem: 8h trabalhadas; ontem: nada (falta de 8h). Hoje fica de fora
    await criar(api, admin.token, "/api/marcacoes", { colaboradorId, data: anteontem, hora: "08:00" });
    await criar(api, admin.token, "/api/marcacoes", { colaboradorId, data: anteontem, hora: "16:00" });
    let r = await banco();
    assert.equal(r.status, 200);
    assert.deepEqual([r.corpo.data.desde, r.corpo.data.ate, r.corpo.data.saldoDias, r.corpo.data.saldo], [anteontem, ontem, -480, -480]);

    assert.equal((await lancar({ data: anteontem, minutos: 600, tipo: "SALDO_INICIAL", motivo: "Saldo do relógio" })).status, 201);
    assert.equal((await lancar({ data: ontem, minutos: -60 })).status, 201);
    r = await banco();
    assert.deepEqual([r.corpo.data.saldoDias, r.corpo.data.saldoAjustes, r.corpo.data.saldo], [-480, 540, 60]);
  });

  it("início hoje: saldo só dos ajustes", async () => {
    await inicio(hoje);
    await lancar({ minutos: 90, tipo: "SALDO_INICIAL", motivo: "Saldo inicial" });
    assert.equal((await banco()).corpo.data.saldo, 90);
  });
});

describe("banco de horas: lançamentos", () => {
  it("exigem o início, não aceitam data anterior a ele e só um saldo inicial", async () => {
    assert.equal((await lancar({})).status, 409); // sem início
    await inicio(ontem);
    assert.equal((await lancar({ data: anteontem })).status, 400);
    assert.equal((await lancar({ tipo: "SALDO_INICIAL", motivo: "Saldo inicial" })).status, 201);
    assert.equal((await lancar({ tipo: "SALDO_INICIAL", motivo: "Outro saldo" })).status, 409);
    assert.equal((await lancar({ minutos: 0 })).status, 400);
    assert.equal((await lancar({ colaboradorId: 99999 })).status, 400);
  });

  it("lista, exclui e audita", async () => {
    await inicio(ontem);
    const id = (await lancar({ minutos: -30 })).corpo.data.id;
    const lista = await api.pedir(`/api/banco-horas/ajustes?colaboradorId=${colaboradorId}`, { token: admin.token });
    assert.equal(lista.corpo.data.length, 1);

    assert.equal((await api.pedir(`/api/banco-horas/ajustes/${id}`, { metodo: "DELETE", token: admin.token })).status, 200);
    assert.equal((await api.pedir(`/api/banco-horas/ajustes/${id}`, { metodo: "DELETE", token: admin.token })).status, 404);

    const log = await auditoriaDe("AjusteHoras");
    assert.deepEqual(log.map((l) => l.acao), ["CRIAR", "EXCLUIR"]);
    assert.equal(log[1].detalhes.anterior.minutos, -30);
  });

  it("o início do controle é auditado com o valor anterior", async () => {
    await inicio(anteontem);
    await inicio(ontem);
    const log = (await auditoriaDe("Colaborador")).filter((l) => l.detalhes?.controleHorasDesde);
    assert.equal(log.length, 2);
    assert.equal(log[1].detalhes.anterior.controleHorasDesde, anteontem);
    assert.equal((await inicio(ontem, 99999)).status, 404);
    assert.equal((await inicio(somarDias(hoje, 1))).status, 400);
  });
});
