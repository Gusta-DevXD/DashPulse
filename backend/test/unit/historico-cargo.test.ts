import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Cargo } from "../../src/modules/cargo/interfaces/cargo.interfaces.js";
import { montarHistorico, type RegistroCargo } from "../../src/shared/regras/historico-cargo.js";

const ATUAL: Cargo = { id: 1, nome: "Analista", descricao: "RH", salarioReferencia: "3500.00", cargaHorariaSemanal: 44 };

// Uma linha da auditoria num dia de dezembro
const registro = (acao: RegistroCargo["acao"], dia: number, anterior: Cargo | null = null): RegistroCargo =>
  ({ acao, quando: new Date(Date.UTC(2026, 11, dia)), autor: "rh@empresa.com", anterior });

describe("montarHistorico", () => {
  it("compara cada edição com a seguinte, da mais nova para a mais antiga", () => {
    const primeiro = { ...ATUAL, salarioReferencia: "3000.00", cargaHorariaSemanal: 40 };
    const segundo = { ...ATUAL, salarioReferencia: "3200.00", cargaHorariaSemanal: 40 };
    const historico = montarHistorico(ATUAL, [
      registro("CRIAR", 1), registro("EDITAR", 2, primeiro), registro("EDITAR", 3, segundo),
    ]);

    assert.deepEqual(historico.map((e) => [e.quando.getUTCDate(), e.acao, e.mudancas]), [
      [3, "EDITAR", [
        { campo: "salarioReferencia", de: "3200.00", para: "3500.00" },
        { campo: "cargaHorariaSemanal", de: 40, para: 44 },
      ]],
      [2, "EDITAR", [{ campo: "salarioReferencia", de: "3000.00", para: "3200.00" }]],
      [1, "CRIAR", []],
    ]);
  });

  it("não mostra a edição que não mudou nada", () => {
    const historico = montarHistorico(ATUAL, [registro("CRIAR", 1), registro("EDITAR", 2, ATUAL)]);
    assert.deepEqual(historico.map((e) => e.acao), ["CRIAR"]);
  });

  it("sem o valor anterior, não atribui mudança nem a ela nem à edição antes dela", () => {
    const antigo = { ...ATUAL, nome: "Assistente" };
    const historico = montarHistorico(ATUAL, [registro("EDITAR", 1, antigo), registro("EDITAR", 2)]);
    assert.deepEqual(historico.map((e) => e.mudancas), [null, null]);
  });

  it("cargo sem registros tem histórico vazio", () => {
    assert.deepEqual(montarHistorico(ATUAL, []), []);
  });
});
