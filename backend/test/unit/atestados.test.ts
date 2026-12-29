import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { avisosDoAtestado, diasDeFalta, sugerirLancamento } from "../../src/shared/regras/atestados.js";
import type { Jornada } from "../../src/shared/regras/horas.js";

const COMERCIAL: Jornada = [0, 480, 480, 480, 480, 480, 0]; // folga no sábado e no domingo
const NADA = { faltas: 0, diasComPonto: 0, ausencia: false };

describe("atestados: como lançar", () => {
  it("sugere faltas até 15 dias e afastamento a partir do 16º", () => {
    assert.equal(sugerirLancamento("2026-11-02", "2026-11-02"), "FALTAS");
    assert.equal(sugerirLancamento("2026-11-02", "2026-11-16"), "FALTAS"); // 15 dias
    assert.equal(sugerirLancamento("2026-11-02", "2026-11-17"), "AFASTAMENTO"); // 16 dias
  });

  it("pula folgas e feriados; sem horário, só os feriados", () => {
    // Sexta 13/11/2026 a terça 17/11/2026, com feriado na segunda
    const feriados = ["2026-11-16"];
    assert.deepEqual(diasDeFalta("2026-11-13", "2026-11-17", COMERCIAL, feriados), ["2026-11-13", "2026-11-17"]);
    assert.deepEqual(
      diasDeFalta("2026-11-13", "2026-11-17", null, feriados), ["2026-11-13", "2026-11-14", "2026-11-15", "2026-11-17"],
    );
    assert.deepEqual(diasDeFalta("2026-11-14", "2026-11-15", COMERCIAL, []), []); // só o fim de semana
  });
});

describe("atestados: avisos para o RH", () => {
  it("sem nada nas datas e enviado no primeiro dia, não avisa nada", () => {
    assert.deepEqual(avisosDoAtestado("2026-11-02", "2026-11-02", NADA), []);
  });

  it("conta os dias de atraso e o que já existe, no singular e no plural", () => {
    assert.deepEqual(avisosDoAtestado("2026-11-02", "2026-11-03", { faltas: 1, diasComPonto: 1, ausencia: true }), [
      "Enviado 1 dia depois do início.",
      "Já há férias ou afastamento nessas datas: ajuste antes de aprovar.",
      "Já há 1 falta nessas datas: ela passa a justificada ou, no afastamento, é retirada.",
      "Há ponto batido em 1 dia: ao aprovar, essas horas viram extras.",
    ]);
    assert.deepEqual(avisosDoAtestado("2026-11-02", "2026-11-08", { faltas: 2, diasComPonto: 3, ausencia: false }), [
      "Enviado 6 dias depois do início.",
      "Já há 2 faltas nessas datas: elas passam a justificadas ou, no afastamento, são retiradas.",
      "Há ponto batido em 3 dias: ao aprovar, essas horas viram extras.",
    ]);
  });
});
