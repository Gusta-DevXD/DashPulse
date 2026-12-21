import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { hojeNoBrasil, somarDias } from "../../src/shared/regras/datas.js";
import { calcularDias, totalizar, type Jornada } from "../../src/shared/regras/horas.js";
import { auditoriaDe, criar, dadosCargo, dadosColaborador, limparBanco, logar, PERFIS, subirApi, type Api } from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let cargoId: number;
let colaboradorId: number; // admitido em 01/03/2026
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  cargoId = (await criar(api, admin.token, "/api/cargos", dadosCargo())).id;
  colaboradorId = (await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId))).id;
});
afterEach(() => api.fechar());
after(() => pool.end());

// Pede em /api/marcacoes como ADMIN, a não ser que o teste passe outro token
const pedir = (caminho = "", opcoes: Parameters<Api["pedir"]>[1] = {}) =>
  api.pedir(`/api/marcacoes${caminho}`, { token: admin.token, ...opcoes });
const dadosMarcacao = (troca: object = {}) => ({ colaboradorId, data: "2026-04-10", hora: "08:00", ...troca });
const novaMarcacao = (troca: object = {}) => criar(api, admin.token, "/api/marcacoes", dadosMarcacao(troca));
const periodo = (id = colaboradorId, de = "2026-04-01", ate = "2026-04-30") => `?colaboradorId=${id}&de=${de}&ate=${ate}`;

describe("marcações: acesso", () => {
  it("todas as rotas exigem token", async () => {
    const rotas = [["GET", ""], ["GET", "/1"], ["POST", ""], ["PUT", "/1"], ["DELETE", "/1"]] as const;
    for (const [metodo, caminho] of rotas) {
      const r = await api.pedir(`/api/marcacoes${caminho}`, { metodo });
      assert.equal(r.status, 401, `${metodo} ${caminho}`);
    }
  });

  it("ADMIN e RH alteram, GESTOR só consulta, FINANCEIRO e FUNCIONARIO ficam de fora", async () => {
    const fixa = await novaMarcacao({ hora: "07:00" });
    // Ordem: listar, buscar, criar, editar, excluir
    const esperado = {
      ADMIN: [200, 200, 201, 200, 200],
      RH: [200, 200, 201, 200, 200],
      GESTOR: [200, 200, 403, 403, 403],
      FINANCEIRO: [403, 403, 403, 403, 403],
      FUNCIONARIO: [403, 403, 403, 403, 403],
    };

    // Cada perfil usa horas próprias, para não esbarrar na batida repetida
    for (const [i, perfil] of PERFIS.entries()) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const hora = (n: number) => `1${i}:0${n}`;
      const alvo = await novaMarcacao({ hora: hora(0) });
      const respostas = [
        await pedir(periodo(), { token }),
        await pedir(`/${fixa.id}`, { token }),
        await pedir("", { metodo: "POST", token, corpo: dadosMarcacao({ hora: hora(1) }) }),
        await pedir(`/${alvo.id}`, { metodo: "PUT", token, corpo: { data: "2026-04-10", hora: hora(2) } }),
        await pedir(`/${alvo.id}`, { metodo: "DELETE", token }),
      ];
      assert.deepEqual(respostas.map((r) => r.status), esperado[perfil], perfil);
    }
  });
});

describe("marcações: CRUD", () => {
  it("cria como MANUAL, busca, edita e exclui", async () => {
    const criada = await novaMarcacao();
    assert.deepEqual(criada, { id: criada.id, colaboradorId, colaboradorNome: "Ana Souza", data: "2026-04-10", hora: "08:00", origem: "MANUAL" });
    assert.deepEqual((await pedir(`/${criada.id}`)).corpo.data, criada);

    const editada = await pedir(`/${criada.id}`, { metodo: "PUT", corpo: { data: "2026-04-11", hora: "08:05" } });
    assert.deepEqual([editada.corpo.data.data, editada.corpo.data.hora], ["2026-04-11", "08:05"]);

    assert.equal((await pedir(`/${criada.id}`, { metodo: "DELETE" })).status, 200);
    assert.equal((await pedir(`/${criada.id}`)).status, 404);
  });

  it("a lista vem em ordem de data e hora, só do colaborador e do período", async () => {
    const outro = await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, { cpf: "11144477735", nome: "Bia Lima" }));
    await novaMarcacao({ data: "2026-04-11", hora: "08:00" });
    await novaMarcacao({ data: "2026-04-10", hora: "13:30" });
    await novaMarcacao({ data: "2026-04-10", hora: "08:00" });
    await novaMarcacao({ data: "2026-05-02", hora: "08:00" }); // fora do período
    await criar(api, admin.token, "/api/marcacoes", dadosMarcacao({ colaboradorId: outro.id })); // de outra pessoa

    const lista = (await pedir(periodo())).corpo.data.map((m: { data: string; hora: string }) => `${m.data} ${m.hora}`);
    assert.deepEqual(lista, ["2026-04-10 08:00", "2026-04-10 13:30", "2026-04-11 08:00"]);
    // Os dois extremos do período entram
    const exato = (await pedir(periodo(colaboradorId, "2026-04-10", "2026-04-11"))).corpo.data;
    assert.equal(exato.length, 3);
  });

  it("a mesma hora vale em outro dia ou para outra pessoa, mas não duas vezes", async () => {
    const outro = await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, { cpf: "11144477735", nome: "Bia Lima" }));
    const primeira = await novaMarcacao();
    await novaMarcacao({ data: "2026-04-11" });
    await criar(api, admin.token, "/api/marcacoes", dadosMarcacao({ colaboradorId: outro.id }));

    const repetida = await pedir("", { metodo: "POST", corpo: dadosMarcacao() });
    assert.equal(repetida.status, 409);
    assert.equal(repetida.corpo.error, "Já há uma marcação nesse dia e hora.");

    // Editar para uma batida que já existe também é recusado; salvar a própria, não
    const segunda = await novaMarcacao({ hora: "09:00" });
    assert.equal((await pedir(`/${segunda.id}`, { metodo: "PUT", corpo: { data: "2026-04-10", hora: "08:00" } })).status, 409);
    assert.equal((await pedir(`/${primeira.id}`, { metodo: "PUT", corpo: { data: "2026-04-10", hora: "08:00" } })).status, 200);
  });

  it("recusa dados inválidos, antes da admissão, data futura e ids inexistentes", async () => {
    const amanha = somarDias(hojeNoBrasil(), 1);
    for (const ruim of [{}, dadosMarcacao({ hora: "24:00" }), dadosMarcacao({ hora: "8:00" }), dadosMarcacao({ data: amanha })]) {
      assert.equal((await pedir("", { metodo: "POST", corpo: ruim })).status, 400);
    }
    const antes = await pedir("", { metodo: "POST", corpo: dadosMarcacao({ data: "2026-02-28" }) });
    assert.equal(antes.status, 400);
    assert.equal(antes.corpo.error, "A marcação não pode ser antes da admissão.");
    assert.equal((await pedir("", { metodo: "POST", corpo: dadosMarcacao({ colaboradorId: 999 }) })).status, 400);

    assert.equal((await pedir("/999", { metodo: "PUT", corpo: { data: "2026-04-10", hora: "08:00" } })).status, 404);
    assert.equal((await pedir("/999", { metodo: "DELETE" })).status, 404);
  });

  it("a lista exige colaborador e período válidos", async () => {
    for (const ruim of ["", "?colaboradorId=1", periodo(colaboradorId, "2026-04-30", "2026-04-01"), periodo(colaboradorId, "2025-01-01", "2026-04-30")]) {
      assert.equal((await pedir(ruim)).status, 400, ruim);
    }
  });
});

describe("marcações: encaixe com o cálculo de horas", () => {
  it("o que a API devolve alimenta calcularDias e bate com o espelho", async () => {
    // 03/11/2026 e 04/11/2026 do espelho do Fabrício (admissão antes)
    const colab = await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId, { cpf: "11144477735", nome: "Fabricio", dataAdmissao: "2025-09-15" }));
    const batidas: Array<[string, string]> = [
      ["2026-11-03", "08:00"], ["2026-11-03", "11:59"], ["2026-11-03", "13:29"], ["2026-11-03", "18:02"],
      ["2026-11-04", "07:54"], ["2026-11-04", "11:57"], ["2026-11-04", "13:29"], ["2026-11-04", "18:02"],
    ];
    // Lança fora de ordem: o cálculo não pode depender da ordem de chegada
    for (const [data, hora] of [...batidas].reverse()) {
      await criar(api, admin.token, "/api/marcacoes", { colaboradorId: colab.id, data, hora });
    }

    const lista = (await pedir(periodo(colab.id, "2026-11-03", "2026-11-04"))).corpo.data as Array<{ data: string; hora: string }>;
    const jornada: Jornada = [0, 510, 510, 510, 510, 480, 120];
    const totais = totalizar(calcularDias(jornada, lista.map(({ data, hora }) => ({ data, hora })), "2026-11-03", "2026-11-04"));
    assert.deepEqual([totais.trabalhado, totais.extras, totais.faltas, totais.saldo], [1028, 8, 0, 8]); // 08:32 + 08:36, +00:02 +00:06
  });
});

describe("marcações: auditoria (RF05)", () => {
  it("registra quem criou, editou e excluiu, com a linha anterior", async () => {
    const { id } = await novaMarcacao();
    await pedir(`/${id}`, { metodo: "PUT", corpo: { data: "2026-04-10", hora: "08:05" } });
    await pedir(`/${id}`, { metodo: "DELETE" });

    const log = await auditoriaDe("Marcacao");
    assert.deepEqual(log.map((l) => l.acao), ["CRIAR", "EDITAR", "EXCLUIR"]);
    assert.ok(log.every((l) => l.usuarioId === admin.id && l.entidadeId === id));
    const antes = { id, colaboradorId, colaboradorNome: "Ana Souza", data: "2026-04-10", origem: "MANUAL" };
    assert.deepEqual(log[1].detalhes, { anterior: { ...antes, hora: "08:00" } });
    assert.deepEqual(log[2].detalhes, { anterior: { ...antes, hora: "08:05" } });
  });
});
