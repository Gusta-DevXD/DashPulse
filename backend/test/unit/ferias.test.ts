import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { diasEntre, somarAnos, somarDias } from "../../src/shared/regras/datas.js";
import { periodosDeFerias } from "../../src/shared/regras/ferias.js";

const ferias = (inicio: string, fim: string) => ({ tipo: "FERIAS" as const, inicio, fim });
const ADMISSAO = "2025-01-10";
const HOJE = "2026-12-21";

describe("datas", () => {
  it("soma dias atravessando o fim do mês e do ano", () => {
    assert.equal(somarDias("2026-01-31", 1), "2026-02-01");
    assert.equal(somarDias("2026-12-31", 1), "2027-01-01");
    assert.equal(somarDias("2027-01-01", -1), "2026-12-31");
  });

  it("29/02 mais um ano vira 01/03", () => {
    assert.equal(somarAnos("2024-02-29", 1), "2025-03-01");
    assert.equal(somarAnos("2024-02-29", 4), "2028-02-29");
  });

  it("conta o primeiro e o último dia", () => {
    assert.equal(diasEntre("2026-01-01", "2026-01-01"), 1);
    assert.equal(diasEntre("2026-01-01", "2026-01-30"), 30);
    assert.equal(diasEntre("2026-12-20", "2027-01-08"), 20);
  });
});

describe("periodosDeFerias", () => {
  it("sem férias, o período completo tem 30 dias e um prazo para começar", () => {
    const [primeiro, segundo, ...resto] = periodosDeFerias(ADMISSAO, [], HOJE);
    assert.deepEqual(primeiro, {
      inicio: "2025-01-10", fim: "2026-01-09", limite: "2027-01-09",
      diasGozados: 0, diasRestantes: 30, iniciarAte: "2026-12-11", completo: true,
    });
    // O segundo ainda está correndo
    assert.equal(segundo!.inicio, "2026-01-10");
    assert.equal(segundo!.completo, false);
    assert.equal(resto.length, 0);
  });

  it("30 dias de férias zeram o período", () => {
    const [primeiro] = periodosDeFerias(ADMISSAO, [ferias("2026-03-02", "2026-03-31")], HOJE);
    assert.equal(primeiro!.diasRestantes, 0);
    assert.equal(primeiro!.iniciarAte, null);
  });

  it("férias divididas somam no mesmo período, e o prazo leva em conta o que falta", () => {
    const [primeiro] = periodosDeFerias(ADMISSAO, [ferias("2026-03-02", "2026-03-21")], HOJE);
    assert.equal(primeiro!.diasGozados, 20);
    // 10 dias que terminam em 09/01/2027 começam em 31/12/2026
    assert.equal(primeiro!.iniciarAte, "2026-12-31");

    const [completo] = periodosDeFerias(ADMISSAO, [ferias("2026-03-02", "2026-03-21"), ferias("2026-07-01", "2026-07-10")], HOJE);
    assert.equal(completo!.diasRestantes, 0);
  });

  it("férias maiores que o saldo continuam no período seguinte", () => {
    const [primeiro, segundo] = periodosDeFerias(ADMISSAO, [ferias("2026-03-02", "2026-04-10")], HOJE);
    assert.equal(primeiro!.diasGozados, 30);
    assert.equal(segundo!.diasGozados, 10);
  });

  it("afastamento não desconta férias", () => {
    const afastamento = { tipo: "AFASTAMENTO" as const, inicio: "2026-03-02", fim: "2026-03-31" };
    const [primeiro] = periodosDeFerias(ADMISSAO, [afastamento], HOJE);
    assert.equal(primeiro!.diasRestantes, 30);
  });

  it("férias registradas fora de ordem são descontadas pela data", () => {
    // A de julho, cadastrada antes, consome o que sobrou da de março
    const [primeiro, segundo] = periodosDeFerias(
      ADMISSAO,
      [ferias("2026-07-01", "2026-07-20"), ferias("2026-03-02", "2026-03-21")],
      HOJE,
    );
    assert.equal(primeiro!.diasGozados, 30);
    assert.equal(segundo!.diasGozados, 10);
  });

  it("admissão hoje ou no futuro não tem período completo", () => {
    assert.deepEqual(periodosDeFerias("2027-02-01", [], HOJE), []);
    const [unico, ...resto] = periodosDeFerias(HOJE, [], HOJE);
    assert.equal(unico!.completo, false);
    assert.equal(resto.length, 0);
  });
});
