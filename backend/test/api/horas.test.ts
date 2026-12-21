import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { criar, dadosCargo, dadosColaborador, limparBanco, logar, PERFIS, subirApi, type Api } from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let cargoId: number;
let colaboradorId: number; // admitido em 01/03/2026, com o horário 4 ligado
let horarioId: number;
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  cargoId = (await criar(api, admin.token, "/api/cargos", dadosCargo())).id;
  colaboradorId = (await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId))).id;
  // Horário 4 do espelho: dom folga, seg a qui 8h30, sex 8h, sáb 2h
  horarioId = (await criar(api, admin.token, "/api/horarios", {
    nome: "Horário 4", domingo: 0, segunda: 510, terca: 510, quarta: 510, quinta: 510, sexta: 480, sabado: 120,
  })).id;
  await ligarHorario(colaboradorId, horarioId);
});
afterEach(() => api.fechar());
after(() => pool.end());

const ligarHorario = async (id: number, horario: number | null) =>
  assert.equal((await api.pedir(`/api/horarios/colaborador/${id}`, { metodo: "PUT", token: admin.token, corpo: { horarioId: horario } })).status, 200);
const marcar = (data: string, ...horas: string[]) =>
  Promise.all(horas.map((hora) => criar(api, admin.token, "/api/marcacoes", { colaboradorId, data, hora })));
const periodo = (de: string, ate: string, id: number | null = colaboradorId) => `?${id ? `colaboradorId=${id}&` : ""}de=${de}&ate=${ate}`;
const espelho = (consulta: string, token = admin.token) => api.pedir(`/api/horas/espelho${consulta}`, { token });
const meuEspelho = (consulta: string, token: string) => api.pedir(`/api/horas/meu-espelho${consulta}`, { token });

describe("horas: acesso", () => {
  it("as duas rotas exigem token", async () => {
    assert.equal((await api.pedir("/api/horas/espelho")).status, 401);
    assert.equal((await api.pedir("/api/horas/meu-espelho")).status, 401);
  });

  it("ADMIN, RH e GESTOR veem o espelho da equipe; FINANCEIRO e FUNCIONARIO não", async () => {
    const esperado = { ADMIN: 200, RH: 200, GESTOR: 200, FINANCEIRO: 403, FUNCIONARIO: 403 };
    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const r = await espelho(periodo("2026-11-03", "2026-11-04"), token);
      assert.equal(r.status, esperado[perfil], perfil);
    }
  });

  it("o funcionário vê só o próprio espelho, mesmo pedindo o de outro", async () => {
    const outro = await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, { cpf: "11144477735", nome: "Bia Lima" }));
    await ligarHorario(outro.id, horarioId);
    const func = await logar(api, "FUNCIONARIO");
    await pool.query(`UPDATE "Colaborador" SET "usuarioId" = $1 WHERE id = $2`, [func.id, colaboradorId]);

    const proprio = await meuEspelho(periodo("2026-11-03", "2026-11-04", outro.id), func.token); // a URL traz o id de outro
    assert.equal(proprio.status, 200);
    assert.equal(proprio.corpo.data.colaborador.id, colaboradorId);
    assert.equal(proprio.corpo.data.colaborador.nome, "Ana Souza");
  });

  it("usuário sem colaborador ligado recebe 404 no meu-espelho", async () => {
    const r = await meuEspelho(periodo("2026-11-03", "2026-11-04", null), admin.token);
    assert.equal(r.status, 404);
    assert.equal(r.corpo.error, "Seu usuário não está ligado a um colaborador.");
  });
});

describe("horas: espelho", () => {
  it("calcula os dias a partir das marcações lançadas pela API", async () => {
    await marcar("2026-11-03", "18:02", "08:00", "13:29", "11:59"); // fora de ordem: não importa
    await marcar("2026-11-04", "07:54", "11:57", "13:29", "18:02");

    const r = await espelho(periodo("2026-11-03", "2026-11-04"));
    assert.equal(r.status, 200);
    const e = r.corpo.data;
    assert.deepEqual(e.horario, { id: horarioId, nome: "Horário 4" });
    assert.deepEqual([e.de, e.ate], ["2026-11-03", "2026-11-04"]);
    assert.deepEqual(e.dias[0].marcacoes, ["08:00", "11:59", "13:29", "18:02"]);
    assert.deepEqual([e.dias[0].trabalhado, e.dias[0].extras, e.dias[1].trabalhado, e.dias[1].extras], [512, 2, 516, 6]);
    assert.deepEqual(e.totais, { carga: 1020, trabalhado: 1028, extras: 8, faltas: 0, saldo: 8 });
  });

  it("feriado, férias e atestado não viram falta; o resto sem marcação, sim", async () => {
    await criar(api, admin.token, "/api/feriados", { data: "2026-11-02", nome: "Finados" });
    await criar(api, admin.token, "/api/ausencias", { colaboradorId, tipo: "FERIAS", inicio: "2026-11-03", fim: "2026-11-04" });
    await criar(api, admin.token, "/api/faltas", { colaboradorId, data: "2026-11-05", justificada: true, motivo: "Atestado" });

    // 02 seg (feriado), 03 e 04 (férias), 05 qui (atestado), 06 sex (nada: falta de 8h)
    const e = (await espelho(periodo("2026-11-02", "2026-11-06"))).corpo.data;
    assert.deepEqual(e.dias.map((d: { semCarga: string | null }) => d.semCarga), ["FERIADO", "AUSENCIA", "AUSENCIA", "ABONO", null]);
    assert.deepEqual(e.totais, { carga: 480, trabalhado: 0, extras: 0, faltas: 480, saldo: -480 });
  });

  it("o espelho não revela o tipo nem o motivo da ausência", async () => {
    await criar(api, admin.token, "/api/ausencias", { colaboradorId, tipo: "AFASTAMENTO", inicio: "2026-11-03", fim: "2026-11-03", motivo: "Cirurgia" });
    const r = await espelho(periodo("2026-11-03", "2026-11-03"));
    assert.equal(r.status, 200);
    assert.equal(r.corpo.data.dias[0].semCarga, "AUSENCIA"); // o dia está lá, só sem o detalhe
    const texto = JSON.stringify(r.corpo);
    assert.ok(!texto.includes("Cirurgia") && !texto.includes("AFASTAMENTO"));
  });

  it("dias antes da admissão não têm carga", async () => {
    const e = (await espelho(periodo("2026-02-27", "2026-03-02"))).corpo.data; // admitido em 01/03 (domingo)
    assert.deepEqual(e.dias.map((d: { semCarga: string | null }) => d.semCarga), ["ANTES_ADMISSAO", "ANTES_ADMISSAO", null, null]);
  });

  it("sem horário ligado, responde 409", async () => {
    await ligarHorario(colaboradorId, null);
    const r = await espelho(periodo("2026-11-03", "2026-11-04"));
    assert.equal(r.status, 409);
    assert.equal(r.corpo.error, "Este colaborador não tem horário cadastrado.");
  });

  it("colaborador inexistente dá 404; filtro inválido dá 400, inclusive com data malformada", async () => {
    assert.equal((await espelho(periodo("2026-11-03", "2026-11-04", 999))).status, 404);
    const ruins = ["", "?colaboradorId=1", periodo("2026-11-04", "2026-11-03"), periodo("2025-01-01", "2026-11-04"), periodo("03/11/2026", "2026-11-04"), periodo("2026-11-03", "04/11/2026")];
    for (const ruim of ruins) assert.equal((await espelho(ruim)).status, 400, ruim);
  });

  it("a lista de marcações também recusa data malformada com 400, e não 500", async () => {
    for (const ruim of [periodo("03/11/2026", "2026-11-04"), periodo("2026-11-03", "04/11/2026")]) {
      assert.equal((await api.pedir(`/api/marcacoes${ruim}`, { token: admin.token })).status, 400, ruim);
    }
  });
});
