import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calcularBanco } from "../../src/shared/regras/banco.js";

describe("calcularBanco", () => {
  const dias = [
    { data: "2026-11-01", saldo: -30 }, // antes do início: ignorado
    { data: "2026-11-03", saldo: 20 },
    { data: "2026-11-04", saldo: -50 },
    { data: "2026-11-05", saldo: 100 }, // hoje: ainda não terminou
  ];

  it("soma os dias fechados desde o início e os ajustes", () => {
    const r = calcularBanco(dias, [{ data: "2026-11-03", minutos: 600 }], "2026-11-02", "2026-11-05");
    assert.deepEqual(r, { saldoDias: -30, saldoAjustes: 600, saldo: 570 });
  });

  it("ignora ajustes anteriores ao início", () => {
    const r = calcularBanco([], [{ data: "2026-10-01", minutos: 60 }, { data: "2026-11-02", minutos: -15 }], "2026-11-02", "2026-11-05");
    assert.equal(r.saldo, -15);
  });

  it("sem dias nem ajustes o saldo é zero", () => {
    assert.deepEqual(calcularBanco([], [], "2026-11-05", "2026-11-05"), { saldoDias: 0, saldoAjustes: 0, saldo: 0 });
  });
});
