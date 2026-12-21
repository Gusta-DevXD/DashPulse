import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { auditoriaDe, criar, dadosCargo, dadosColaborador, limparBanco, logar, PERFIS, subirApi, type Api } from "./ajuda.js";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let colaboradorId: number; // admitido em 01/03/2026
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  const cargo = await criar(api, admin.token, "/api/cargos", dadosCargo());
  colaboradorId = (await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargo.id))).id;
});
afterEach(() => api.fechar());
after(() => pool.end());

// Pede em /api/ausencias como ADMIN, a não ser que o teste passe outro token
const pedir = (caminho = "", opcoes: Parameters<Api["pedir"]>[1] = {}) =>
  api.pedir(`/api/ausencias${caminho}`, { token: admin.token, ...opcoes });
const dadosAusencia = (troca: object = {}) => ({
  colaboradorId, tipo: "FERIAS", inicio: "2026-07-01", fim: "2026-07-10", motivo: "Viagem", ...troca,
});
const novaAusencia = (troca: object = {}) => criar(api, admin.token, "/api/ausencias", dadosAusencia(troca));

describe("ausências: acesso", () => {
  it("todas as rotas exigem token", async () => {
    const rotas = [["GET", ""], ["GET", "/1"], ["POST", ""], ["PUT", "/1"], ["DELETE", "/1"]] as const;
    for (const [metodo, caminho] of rotas) {
      const r = await api.pedir(`/api/ausencias${caminho}`, { metodo });
      assert.equal(r.status, 401, `${metodo} ${caminho}`);
    }
  });

  it("ADMIN e RH alteram, GESTOR só consulta, FINANCEIRO e FUNCIONARIO ficam de fora", async () => {
    const fixa = await novaAusencia({ inicio: "2026-04-01", fim: "2026-04-02" });
    // Ordem: listar, buscar, criar, editar, excluir
    const esperado = {
      ADMIN: [200, 200, 201, 200, 200],
      RH: [200, 200, 201, 200, 200],
      GESTOR: [200, 200, 403, 403, 403],
      FINANCEIRO: [403, 403, 403, 403, 403],
      FUNCIONARIO: [403, 403, 403, 403, 403],
    };

    // Cada perfil usa datas próprias, para não esbarrar na regra da sobreposição
    for (const [i, perfil] of PERFIS.entries()) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const dia = String(10 + i * 3);
      const alvo = await novaAusencia({ inicio: `2026-05-${dia}`, fim: `2026-05-${dia}` });
      const respostas = [
        await pedir("", { token }),
        await pedir(`/${fixa.id}`, { token }),
        await pedir("", { metodo: "POST", token, corpo: dadosAusencia({ inicio: `2026-06-${dia}`, fim: `2026-06-${dia}` }) }),
        await pedir(`/${alvo.id}`, { metodo: "PUT", token, corpo: dadosAusencia({ inicio: `2026-05-${dia}`, fim: `2026-05-${dia}`, tipo: "AFASTAMENTO" }) }),
        await pedir(`/${alvo.id}`, { metodo: "DELETE", token }),
      ];
      assert.deepEqual(respostas.map((r) => r.status), esperado[perfil], perfil);
    }
  });

  it("o GESTOR não recebe o motivo", async () => {
    const { id } = await novaAusencia({ tipo: "AFASTAMENTO", motivo: "Licença médica" });
    const { token } = await logar(api, "GESTOR");

    const lista = (await pedir("", { token })).corpo.data;
    const uma = (await pedir(`/${id}`, { token })).corpo.data;
    for (const ausencia of [lista[0], uma]) {
      assert.equal(ausencia.colaboradorNome, "Ana Souza");
      assert.equal("motivo" in ausencia, false);
    }
    assert.equal((await pedir(`/${id}`)).corpo.data.motivo, "Licença médica");
  });
});

describe("ausências: cadastro", () => {
  it("cria, edita e exclui, com auditoria", async () => {
    const ausencia = await novaAusencia();
    assert.deepEqual(ausencia, {
      id: ausencia.id, colaboradorId, colaboradorNome: "Ana Souza", tipo: "FERIAS",
      inicio: "2026-07-01", fim: "2026-07-10", motivo: "Viagem", dias: 10,
    });

    const editada = await pedir(`/${ausencia.id}`, { metodo: "PUT", corpo: dadosAusencia({ fim: "2026-07-20", motivo: "" }) });
    assert.equal(editada.status, 200);
    assert.equal(editada.corpo.data.dias, 20);
    assert.equal(editada.corpo.data.motivo, null);

    assert.equal((await pedir(`/${ausencia.id}`, { metodo: "DELETE" })).status, 200);
    assert.equal((await pedir(`/${ausencia.id}`)).status, 404);

    const registros = await auditoriaDe("Ausencia");
    assert.deepEqual(registros.map((r) => r.acao), ["CRIAR", "EDITAR", "EXCLUIR"]);
    assert.equal(registros[1].detalhes.anterior.fim, "2026-07-10");
    assert.equal(registros[2].detalhes.anterior.fim, "2026-07-20");
  });

  it("recusa sobreposição, mas aceita períodos encostados e a edição das próprias datas", async () => {
    const julho = await novaAusencia();

    const sobreposta = await pedir("", { metodo: "POST", corpo: dadosAusencia({ inicio: "2026-07-10", fim: "2026-07-15" }) });
    assert.equal(sobreposta.status, 409);
    assert.equal(sobreposta.corpo.error, "Já há férias ou afastamento registrado nessas datas.");
    // Afastamento também conta
    const afastamento = await pedir("", { metodo: "POST", corpo: dadosAusencia({ tipo: "AFASTAMENTO", inicio: "2026-06-25", fim: "2026-07-01" }) });
    assert.equal(afastamento.status, 409);

    // Começa no dia seguinte ao fim da outra
    await novaAusencia({ inicio: "2026-07-11", fim: "2026-07-12" });
    // Editar sem mudar as datas não esbarra em si mesma
    const mesma = await pedir(`/${julho.id}`, { metodo: "PUT", corpo: dadosAusencia({ motivo: "Outro" }) });
    assert.equal(mesma.status, 200);
  });

  it("recusa colaborador inexistente e início antes da admissão", async () => {
    const inexistente = await pedir("", { metodo: "POST", corpo: dadosAusencia({ colaboradorId: 9999 }) });
    assert.equal(inexistente.status, 400);
    assert.equal(inexistente.corpo.error, "Colaborador não encontrado.");

    const antes = await pedir("", { metodo: "POST", corpo: dadosAusencia({ inicio: "2026-02-20", fim: "2026-03-05" }) });
    assert.equal(antes.status, 400);
    assert.equal(antes.corpo.error, "A ausência não pode começar antes da admissão.");
  });

  it("filtra por colaborador e por tipo, do início mais recente para o mais antigo", async () => {
    const abril = await novaAusencia({ inicio: "2026-04-01", fim: "2026-04-05" });
    const julho = await novaAusencia();
    await novaAusencia({ tipo: "AFASTAMENTO", inicio: "2026-09-01", fim: "2026-09-02" });

    const ferias = (await pedir("?tipo=FERIAS")).corpo.data;
    assert.deepEqual(ferias.map((a: { id: number }) => a.id), [julho.id, abril.id]);
    assert.equal((await pedir(`?colaboradorId=${colaboradorId}`)).corpo.data.length, 3);
    assert.equal((await pedir("?colaboradorId=9999")).corpo.data.length, 0);
    assert.equal((await pedir("?tipo=LICENCA")).status, 400);
  });
});
