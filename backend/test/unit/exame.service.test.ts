import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Exame, IExameRepository } from "../../src/modules/exame/interfaces/exame.interfaces.js";
import { ExameService } from "../../src/modules/exame/services/exame.service.js";
import { hojeNoBrasil } from "../../src/shared/regras/datas.js";
import { statusDoExame } from "../../src/shared/regras/exame.js";

const DADOS = { colaboradorId: 1, tipo: "PERIODICO", dataRealizacao: "2026-01-10", dataVencimento: "2027-01-10" };
const EXAME: Exame = {
  id: 1, colaboradorId: 1, colaboradorNome: "Ana Souza", tipo: "PERIODICO",
  dataRealizacao: "2026-01-10", dataVencimento: "2027-01-10", observacao: null,
};

const erroDoBanco = (code: string) => Object.assign(new Error("banco"), { code });

// Repository falso: o exame existe e tudo dá certo, salvo o que o teste trocar
function montar(trocas: Partial<IExameRepository> = {}) {
  const repository: IExameRepository = {
    async listar() { return [EXAME]; },
    async buscarPorId() { return EXAME; },
    async criar() { return EXAME; },
    async editar() { return EXAME; },
    async excluir() { return true; },
    ...trocas,
  };
  return new ExameService(repository);
}

describe("statusDoExame", () => {
  const hoje = "2026-12-21";

  it("sem data de realização, está pendente", () => {
    assert.equal(statusDoExame({ dataRealizacao: null, dataVencimento: "2026-01-01" }, hoje), "PENDENTE");
  });

  it("vence só depois do dia do vencimento", () => {
    assert.equal(statusDoExame({ dataRealizacao: "2025-12-21", dataVencimento: "2026-12-21" }, hoje), "REALIZADO");
    assert.equal(statusDoExame({ dataRealizacao: "2025-12-20", dataVencimento: "2026-12-20" }, hoje), "VENCIDO");
  });

  it("realizado sem vencimento nunca vence", () => {
    assert.equal(statusDoExame({ dataRealizacao: "2020-01-01", dataVencimento: null }, hoje), "REALIZADO");
  });

  it("hoje é calculado no horário de Brasília", () => {
    // 02h em UTC ainda é o dia anterior em Brasília (UTC-3)
    assert.equal(hojeNoBrasil(new Date("2026-12-22T02:00:00Z")), "2026-12-21");
  });
});

describe("ExameService", () => {
  it("devolve o exame com o status calculado", async () => {
    const exame = await montar().buscarPorId("1");
    assert.equal(exame.status, "REALIZADO");
  });

  it("recusa datas fora da regra e tipo inválido, sem ir ao banco", async () => {
    const service = montar({ criar: () => assert.fail("não deveria gravar") });
    const invalidos = [
      { ...DADOS, dataVencimento: "2026-01-10" }, // vencimento igual à realização
      { ...DADOS, dataRealizacao: "2999-01-01", dataVencimento: null }, // realização no futuro
      { ...DADOS, tipo: "OUTRO" },
      { ...DADOS, dataRealizacao: "10/01/2026" },
      { ...DADOS, colaboradorId: "1" },
    ];
    for (const dados of invalidos) {
      await assert.rejects(service.criar(dados, 1), { status: 400, codigo: "VALIDACAO_INVALIDA" }, JSON.stringify(dados));
    }
  });

  it("aceita exame pendente, sem datas", async () => {
    let gravado: unknown;
    const service = montar({ async criar(dados) { gravado = dados; return EXAME; } });
    await service.criar({ colaboradorId: 1, tipo: "ADMISSIONAL" }, 1);
    assert.deepEqual(gravado, { colaboradorId: 1, tipo: "ADMISSIONAL", dataRealizacao: null, dataVencimento: null, observacao: null });
  });

  it("responde 404 quando o exame não existe", async () => {
    const service = montar({
      async buscarPorId() { return null; },
      async editar() { return null; },
      async excluir() { return false; },
    });
    const esperado = { status: 404, codigo: "EXAME_NAO_ENCONTRADO" };

    await assert.rejects(service.buscarPorId("9"), esperado);
    await assert.rejects(service.editar("9", DADOS, 1), esperado);
    await assert.rejects(service.excluir("9", 1), esperado);
  });

  it("traduz colaborador inexistente em 400, ao criar e ao editar", async () => {
    const inexistente = async () => { throw erroDoBanco("23503"); };
    const service = montar({ criar: inexistente, editar: inexistente });
    const esperado = { status: 400, codigo: "COLABORADOR_INVALIDO" };

    await assert.rejects(service.criar(DADOS, 1), esperado);
    await assert.rejects(service.editar("1", DADOS, 1), esperado);
  });

  it("filtra pelo status calculado", async () => {
    const vencido: Exame = { ...EXAME, id: 2, dataRealizacao: "2020-01-01", dataVencimento: "2021-01-01" };
    const service = montar({ async listar() { return [EXAME, vencido]; } });

    assert.deepEqual((await service.listar({ status: "VENCIDO" })).map((e) => e.id), [2]);
    assert.equal((await service.listar({})).length, 2);
    await assert.rejects(service.listar({ status: "ATRASADO" }), { status: 400 });
    await assert.rejects(service.listar({ colaboradorId: "abc" }), { status: 400 });
  });
});
