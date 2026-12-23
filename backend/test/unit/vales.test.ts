import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calcularVale, deCentavos, paraCentavos, periodoDasFaltas, totalDoVale, type DadosVale } from "../../src/shared/regras/vales.js";

// Janeiro/2027 tem 21 dias de segunda a sexta; o feriado do dia 1º deixa 20
const dados = (troca: Partial<DadosVale> = {}): DadosVale => ({
  base: "DIARIO", descontaFaltas: true, vigencias: [{ valeId: 1, inicio: "2026-03-01", fim: null }],
  admissao: "2026-03-01", dataFim: null, jornada: [0, 510, 510, 510, 510, 510, 0],
  feriados: ["2027-01-01"], ausencias: [], faltas: [], ...troca,
});
const calcular = (troca: Partial<DadosVale> = {}) => calcularVale(dados(troca), "2027-01", "2026-12-01", "2026-12-27");
const um = (dias: number | null, faltas = 0) => [{ valeId: 1, dias, faltas }];

describe("calcularVale: por dia", () => {
  it("conta os dias com carga, sem o feriado", () => assert.deepEqual(calcular(), um(20)));

  it("tira férias e afastamentos, mesmo os que atravessam o mês", () => {
    assert.deepEqual(calcular({ ausencias: [{ inicio: "2027-01-04", fim: "2027-01-15" }] }), um(10));
    assert.deepEqual(calcular({ ausencias: [{ inicio: "2026-12-20", fim: "2027-01-08" }] }), um(15));
    assert.deepEqual(calcular({ ausencias: [{ inicio: "2026-12-20", fim: "2027-02-08" }] }), um(0));
  });

  it("respeita a admissão, o fim do estágio e a vigência", () => {
    assert.deepEqual(calcular({ admissao: "2027-01-18" }), um(10));
    assert.deepEqual(calcular({ dataFim: "2027-01-08" }), um(5));
    assert.deepEqual(calcular({ vigencias: [{ valeId: 1, inicio: "2027-01-11", fim: "2027-01-15" }] }), um(5));
    assert.deepEqual(calcular({ vigencias: [{ valeId: 1, inicio: "2027-02-01", fim: null }] }), []);
    assert.deepEqual(calcular({ admissao: "2027-02-01" }), []);
  });

  it("desconta só as faltas do período, em dia de trabalho", () => {
    const faltas = ["2026-11-30", "2026-12-01", "2026-12-06", "2026-12-25", "2026-12-27", "2026-12-28", "2026-12-04"];
    // Ficam 01 e 04/12: 06 e 27 são domingo, 25 é feriado, 30/11 e 28/12 estão fora do período
    assert.deepEqual(calcular({ faltas, feriados: ["2026-12-25", "2027-01-01"] }), um(20, 2));
    assert.deepEqual(calcular({ faltas, descontaFaltas: false }), um(20, 0));
  });

  it("não desconta falta de quando a pessoa não tinha o vale", () => {
    const vigencias = [{ valeId: 1, inicio: "2026-12-10", fim: null }];
    assert.deepEqual(calcular({ vigencias, faltas: ["2026-12-09", "2026-12-10"] }), um(20, 1));
  });

  it("sem horário, deixa os dias para digitar e mantém as faltas", () => {
    assert.deepEqual(calcular({ jornada: null, faltas: ["2026-12-02"] }), um(null, 1));
  });

  it("valor mudado no meio do mês: cada vigência com os seus dias", () => {
    const vigencias = [{ valeId: 2, inicio: "2027-01-16", fim: null }, { valeId: 1, inicio: "2026-03-01", fim: "2027-01-15" }];
    assert.deepEqual(calcular({ vigencias, faltas: ["2026-12-02"] }), [
      { valeId: 1, dias: 10, faltas: 1 }, { valeId: 2, dias: 10, faltas: 0 },
    ]);
  });

  it("valor mudado na virada do mês: a falta do vale encerrado sai do novo, uma vez só", () => {
    const vigencias = [{ valeId: 1, inicio: "2026-03-01", fim: "2026-12-31" }, { valeId: 2, inicio: "2027-01-01", fim: null }];
    assert.deepEqual(calcular({ vigencias, faltas: ["2026-12-02"] }), [{ valeId: 2, dias: 20, faltas: 1 }]);
  });
});

describe("calcularVale: por mês", () => {
  it("é cheio, sem dias nem faltas, e vale a última vigência", () => {
    const vigencias = [{ valeId: 1, inicio: "2026-03-01", fim: "2027-01-15" }, { valeId: 2, inicio: "2027-01-16", fim: null }];
    assert.deepEqual(calcular({ base: "MENSAL", faltas: ["2026-12-02"] }), um(null));
    assert.deepEqual(calcular({ base: "MENSAL", vigencias }), [{ valeId: 2, dias: null, faltas: 0 }]);
  });
});

describe("totalDoVale", () => {
  const diario = { base: "DIARIO" as const, valor: 1100, dias: 20, faltas: 0, ajuste: 0 };

  it("multiplica os dias menos as faltas e soma o ajuste", () => {
    assert.equal(totalDoVale({ ...diario, faltas: 2 }), 19800);
    assert.equal(totalDoVale({ ...diario, faltas: 2, ajuste: -800 }), 19000);
    assert.equal(totalDoVale({ ...diario, base: "MENSAL", valor: 30000, dias: null, ajuste: 500 }), 30500);
  });

  it("nunca fica negativo", () => {
    assert.equal(totalDoVale({ ...diario, dias: 1, faltas: 3, ajuste: 500 }), 500);
    assert.equal(totalDoVale({ ...diario, dias: 1, ajuste: -5000 }), 0);
  });

  it("converte reais e centavos sem perder nada", () => {
    for (const valor of ["0.29", "1.15", "5.50", "99999.99"]) assert.equal(deCentavos(paraCentavos(valor)), valor);
  });
});

describe("periodoDasFaltas", () => {
  it("no primeiro fechamento, desde o dia 1º do mês anterior ao do vale", () => {
    assert.deepEqual(periodoDasFaltas("2027-01", null, "2026-12-28"), { faltasDe: "2026-12-01", faltasAte: "2026-12-27" });
  });
  it("depois, do dia seguinte ao corte até ontem", () => {
    assert.deepEqual(periodoDasFaltas("2027-02", "2026-12-27", "2027-01-28"), { faltasDe: "2026-12-28", faltasAte: "2027-01-27" });
  });
  it("dois fechamentos no mesmo dia: o segundo não desconta nada", () => {
    const { faltasDe, faltasAte } = periodoDasFaltas("2027-02", "2027-01-27", "2027-01-28");
    assert.ok(faltasDe > faltasAte);
  });
});
