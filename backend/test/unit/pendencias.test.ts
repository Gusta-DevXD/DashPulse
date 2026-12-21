import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { somarDias } from "../../src/shared/regras/datas.js";
import { montarPendencias, situacaoDe, type DadosPendencia } from "../../src/shared/regras/pendencias.js";

const HOJE = "2026-12-21";
const colaborador = (troca: Partial<DadosPendencia> = {}): DadosPendencia => ({
  id: 1, nome: "Ana", admissao: "2020-01-01", tipoContrato: "CLT", dataFim: null, vencimentoExame: null, ferias: [], faltas: [], ...troca,
});
const resumo = (c: DadosPendencia, dias = 60) =>
  montarPendencias([c], HOJE, dias).map((p) => [p.tipo, p.vencimento, p.situacao, p.dias]);

describe("situacaoDe", () => {
  it("vencido só depois do dia do vencimento", () => {
    assert.equal(situacaoDe("2026-12-21", HOJE), "PROXIMO");
    assert.equal(situacaoDe("2026-12-20", HOJE), "VENCIDO");
  });
});

describe("montarPendencias", () => {
  it("sem nada perto de vencer, a lista fica vazia", () => {
    // Admitida em 10/01/2026: experiência acabou e o primeiro período ainda corre
    assert.deepEqual(resumo(colaborador({ admissao: "2026-01-10" })), []);
  });

  it("exame vencido ou dentro do prazo aparece; fora do prazo, não", () => {
    assert.deepEqual(resumo(colaborador({ admissao: "2026-06-01", vencimentoExame: "2026-12-01" })), [["EXAME", "2026-12-01", "VENCIDO", -20]]);
    assert.deepEqual(resumo(colaborador({ admissao: "2026-06-01", vencimentoExame: "2027-01-10" })), [["EXAME", "2027-01-10", "PROXIMO", 20]]);
    assert.deepEqual(resumo(colaborador({ admissao: "2026-06-01", vencimentoExame: "2027-06-01" })), []);
  });

  it("experiência: só a próxima fase que ainda não passou", () => {
    // Admitida em 01/12: 45 dias terminam em 14/01, 90 em 28/02
    assert.deepEqual(resumo(colaborador({ admissao: "2026-12-01" })), [["EXPERIENCIA", "2027-01-14", "PROXIMO", 24]]);
    // Admitida em 01/11: os 45 dias já passaram (15/12); os 90 terminam em 29/01
    assert.deepEqual(resumo(colaborador({ admissao: "2026-11-01" })), [["EXPERIENCIA", "2027-01-29", "PROXIMO", 39]]);
    // Fora do prazo de 30 dias
    assert.deepEqual(resumo(colaborador({ admissao: "2026-11-01" }), 30), []);
  });

  it("férias: período completo com saldo, vencendo em iniciarAte", () => {
    // Admitida em 10/01/2025: limite 09/01/2027, começar 30 dias até 11/12/2026 (já passou)
    assert.deepEqual(resumo(colaborador({ admissao: "2025-01-10" })), [["FERIAS", "2026-12-11", "VENCIDO", -10]]);
    // Com 20 dias gozados, os 10 restantes podem começar até 31/12/2026
    const parcial = colaborador({ admissao: "2025-01-10", ferias: [{ inicio: "2026-03-01", fim: "2026-03-20" }] });
    assert.deepEqual(resumo(parcial), [["FERIAS", "2026-12-31", "PROXIMO", 10]]);
    // Tudo gozado: nada pendente
    const quitado = colaborador({ admissao: "2025-01-10", ferias: [{ inicio: "2026-03-01", fim: "2026-03-30" }] });
    assert.deepEqual(resumo(quitado), []);
  });

  it("faltas injustificadas reduzem os dias de férias a começar", () => {
    // Faltas em dias seguidos dentro do primeiro aquisitivo (10/01/2025 a 09/01/2026)
    const faltasEm = (n: number) => Array.from({ length: n }, (_, i) => somarDias("2025-03-01", i));
    const [pendencia] = montarPendencias([colaborador({ admissao: "2025-01-10", faltas: faltasEm(6) })], HOJE, 60);
    assert.equal(pendencia!.descricao, "Começar 24 dias de férias");
    assert.equal(pendencia!.vencimento, "2026-12-17");
    // Com mais de 32 faltas o direito se perdeu: não há o que começar
    assert.deepEqual(montarPendencias([colaborador({ admissao: "2025-01-10", faltas: faltasEm(33) })], HOJE, 60), []);
  });

  it("férias com o limite já passado não aparecem (já são pagas em dobro)", () => {
    // Admitida em 01/06/2023: o primeiro período venceu em 31/05/2025
    const tipos = montarPendencias([colaborador({ admissao: "2023-06-01" })], HOJE, 60).map((p) => p.vencimento);
    assert.ok(tipos.every((v) => v >= "2026-01-01"), String(tipos));
  });

  it("estágio: o fim aparece mesmo vencido, sem experiência nem férias", () => {
    const vencido = colaborador({ admissao: "2026-12-01", tipoContrato: "ESTAGIO", dataFim: "2026-12-15" });
    assert.deepEqual(resumo(vencido), [["ESTAGIO", "2026-12-15", "VENCIDO", -6]]);
    const longe = colaborador({ admissao: "2024-01-01", tipoContrato: "ESTAGIO", dataFim: "2027-06-01" });
    assert.deepEqual(resumo(longe), []);
  });

  it("ordena pelo vencimento e depois pelo nome", () => {
    const lista = montarPendencias(
      [
        colaborador({ id: 1, nome: "Bia", admissao: "2026-06-01", vencimentoExame: "2027-01-05" }),
        colaborador({ id: 2, nome: "Ana", admissao: "2026-06-01", vencimentoExame: "2027-01-05" }),
        colaborador({ id: 3, nome: "Caio", admissao: "2026-06-01", vencimentoExame: "2026-12-30" }),
      ],
      HOJE,
      60,
    );
    assert.deepEqual(lista.map((p) => p.colaboradorNome), ["Caio", "Ana", "Bia"]);
  });
});
