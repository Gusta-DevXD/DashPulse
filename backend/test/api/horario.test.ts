import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { auditoriaDe, criar, dadosCargo, dadosColaborador, limparBanco, logar, PERFIS, subirApi, type Api } from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
});
afterEach(() => api.fechar());
after(() => pool.end());

// Pede em /api/horarios como ADMIN, a não ser que o teste passe outro token
const pedir = (caminho = "", opcoes: Parameters<Api["pedir"]>[1] = {}) =>
  api.pedir(`/api/horarios${caminho}`, { token: admin.token, ...opcoes });
const dadosHorario = (troca: object = {}) => ({
  nome: "Horário 4", domingo: 0, segunda: 510, terca: 510, quarta: 510, quinta: 510, sexta: 480, sabado: 120, ...troca,
});
const novoHorario = (troca: object = {}) => criar(api, admin.token, "/api/horarios", dadosHorario(troca));

// Cria um cargo e um colaborador (CPF diferente a cada chamada não é preciso: um só por teste)
async function novoColaborador() {
  const cargo = await criar(api, admin.token, "/api/cargos", dadosCargo());
  return criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargo.id));
}
const vincular = (colaboradorId: number, horarioId: number | null, token = admin.token) =>
  pedir(`/colaborador/${colaboradorId}`, { metodo: "PUT", token, corpo: { horarioId } });
const emUso = async (id: number) => (await pedir(`/${id}`)).corpo.data.emUso as number;

describe("horários: acesso", () => {
  it("todas as rotas exigem token", async () => {
    const rotas = [["GET", ""], ["GET", "/1"], ["POST", ""], ["PUT", "/1"], ["DELETE", "/1"], ["PUT", "/colaborador/1"]] as const;
    for (const [metodo, caminho] of rotas) {
      const r = await api.pedir(`/api/horarios${caminho}`, { metodo });
      assert.equal(r.status, 401, `${metodo} ${caminho}`);
    }
  });

  it("ADMIN e RH alteram, GESTOR só consulta, FINANCEIRO e FUNCIONARIO ficam de fora", async () => {
    const colaborador = await novoColaborador();
    // Ordem: listar, buscar, criar, editar, excluir, vincular
    const esperado = {
      ADMIN: [200, 200, 201, 200, 200, 200],
      RH: [200, 200, 201, 200, 200, 200],
      GESTOR: [200, 200, 403, 403, 403, 403],
      FINANCEIRO: [403, 403, 403, 403, 403, 403],
      FUNCIONARIO: [403, 403, 403, 403, 403, 403],
    };

    // Cada perfil usa nomes próprios, para não esbarrar no nome repetido
    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const fixo = await novoHorario({ nome: `Fixo ${perfil}` });
      const alvo = await novoHorario({ nome: `Alvo ${perfil}` });
      const respostas = [
        await pedir("", { token }),
        await pedir(`/${fixo.id}`, { token }),
        await pedir("", { metodo: "POST", token, corpo: dadosHorario({ nome: `Novo ${perfil}` }) }),
        await pedir(`/${alvo.id}`, { metodo: "PUT", token, corpo: dadosHorario({ nome: `Alvo ${perfil}`, sabado: 0 }) }),
        await pedir(`/${alvo.id}`, { metodo: "DELETE", token }),
        await vincular(colaborador.id, fixo.id, token),
      ];
      assert.deepEqual(respostas.map((r) => r.status), esperado[perfil], perfil);
    }
  });
});

describe("horários: CRUD", () => {
  it("cria, busca, edita e exclui", async () => {
    const criado = await novoHorario();
    assert.deepEqual(criado, { id: criado.id, emUso: 0, ...dadosHorario() });
    assert.deepEqual((await pedir(`/${criado.id}`)).corpo.data, criado);

    const editado = await pedir(`/${criado.id}`, { metodo: "PUT", corpo: dadosHorario({ sabado: 0 }) });
    assert.equal(editado.corpo.data.sabado, 0);

    assert.equal((await pedir(`/${criado.id}`, { metodo: "DELETE" })).status, 200);
    assert.equal((await pedir(`/${criado.id}`)).status, 404);
  });

  it("lista em ordem de nome", async () => {
    await novoHorario({ nome: "Noite" });
    await novoHorario({ nome: "Comercial" });
    const nomes = (await pedir()).corpo.data.map((h: { nome: string }) => h.nome);
    assert.deepEqual(nomes, ["Comercial", "Noite"]);
  });

  it("não aceita dois horários com o mesmo nome, nem editando", async () => {
    const primeiro = await novoHorario();
    const segundo = await novoHorario({ nome: "Outro" });

    const repetido = await pedir("", { metodo: "POST", corpo: dadosHorario() });
    assert.equal(repetido.status, 409);
    assert.equal(repetido.corpo.error, "Já existe um horário com esse nome.");
    assert.equal((await pedir(`/${segundo.id}`, { metodo: "PUT", corpo: dadosHorario() })).status, 409);
    // Salvar com o próprio nome é permitido
    assert.equal((await pedir(`/${primeiro.id}`, { metodo: "PUT", corpo: dadosHorario({ sabado: 60 }) })).status, 200);
  });

  it("recusa dados inválidos e id inexistente", async () => {
    for (const ruim of [{}, dadosHorario({ nome: "" }), dadosHorario({ segunda: -1 }), dadosHorario({ segunda: 1441 }), dadosHorario({ segunda: "8h" })]) {
      assert.equal((await pedir("", { metodo: "POST", corpo: ruim })).status, 400);
    }
    const folgaTotal = dadosHorario({ segunda: 0, terca: 0, quarta: 0, quinta: 0, sexta: 0, sabado: 0 });
    const r = await pedir("", { metodo: "POST", corpo: folgaTotal });
    assert.equal(r.status, 400);
    assert.equal(r.corpo.error, "O horário precisa ter ao menos um dia de trabalho.");

    assert.equal((await pedir("/999", { metodo: "PUT", corpo: dadosHorario() })).status, 404);
    assert.equal((await pedir("/999", { metodo: "DELETE" })).status, 404);
  });
});

describe("horários: vínculo com o colaborador", () => {
  it("liga e desliga, e emUso acompanha", async () => {
    const horario = await novoHorario();
    const colaborador = await novoColaborador();

    assert.equal((await vincular(colaborador.id, horario.id)).status, 200);
    assert.equal(await emUso(horario.id), 1);
    assert.equal((await vincular(colaborador.id, null)).status, 200);
    assert.equal(await emUso(horario.id), 0);
  });

  it("horário em uso não é excluído; livre, sim", async () => {
    const horario = await novoHorario();
    const colaborador = await novoColaborador();
    await vincular(colaborador.id, horario.id);

    const recusa = await pedir(`/${horario.id}`, { metodo: "DELETE" });
    assert.equal(recusa.status, 409);
    assert.equal(recusa.corpo.error, "Há colaboradores neste horário.");

    await vincular(colaborador.id, null);
    assert.equal((await pedir(`/${horario.id}`, { metodo: "DELETE" })).status, 200);
  });

  it("colaborador ou horário inexistente e corpo inválido", async () => {
    const horario = await novoHorario();
    const colaborador = await novoColaborador();

    assert.equal((await vincular(999, horario.id)).status, 404);
    const semHorario = await vincular(colaborador.id, 999);
    assert.equal(semHorario.status, 400);
    assert.equal(semHorario.corpo.error, "Horário não encontrado.");
    for (const corpo of [{}, { horarioId: "1" }, { horarioId: 0 }]) {
      assert.equal((await pedir(`/colaborador/${colaborador.id}`, { metodo: "PUT", corpo })).status, 400);
    }
  });
});

describe("horários: auditoria (RF05)", () => {
  it("registra quem criou, editou e excluiu, com a linha anterior", async () => {
    const { id } = await novoHorario();
    await pedir(`/${id}`, { metodo: "PUT", corpo: dadosHorario({ sabado: 0 }) });
    await pedir(`/${id}`, { metodo: "DELETE" });

    const log = await auditoriaDe("Horario");
    assert.deepEqual(log.map((l) => l.acao), ["CRIAR", "EDITAR", "EXCLUIR"]);
    assert.ok(log.every((l) => l.usuarioId === admin.id && l.entidadeId === id));
    assert.deepEqual(log[1].detalhes, { anterior: { id, emUso: 0, ...dadosHorario() } });
    assert.deepEqual(log[2].detalhes, { anterior: { id, emUso: 0, ...dadosHorario({ sabado: 0 }) } });
  });

  it("o vínculo é registrado no colaborador, com o horário anterior", async () => {
    const a = await novoHorario();
    const b = await novoHorario({ nome: "Outro" });
    const colaborador = await novoColaborador();
    await vincular(colaborador.id, a.id);
    await vincular(colaborador.id, b.id);

    const log = (await auditoriaDe("Colaborador")).filter((l) => l.entidadeId === colaborador.id && l.acao === "EDITAR");
    assert.deepEqual(log.map((l) => l.detalhes), [
      { anterior: { horarioId: null }, horarioId: a.id },
      { anterior: { horarioId: a.id }, horarioId: b.id },
    ]);
  });
});
