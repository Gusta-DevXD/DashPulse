import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { montarEspelho, type DadosEspelho } from "../../src/shared/regras/espelho.js";
import { minParaHhmm, type Jornada, type Marcacao } from "../../src/shared/regras/horas.js";

// HORARIO 4 do espelho: dom folga, seg a qui 8:30, sex 8:00, sáb 2:00
const JORNADA: Jornada = [0, 510, 510, 510, 510, 480, 120];
const HOJE = "2026-12-21";

const dia = (data: string, ...horas: string[]): Marcacao[] => horas.map((hora) => ({ data, hora }));
const dados = (troca: Partial<DadosEspelho> = {}): DadosEspelho => ({
  admissao: "2025-09-15", jornada: JORNADA, marcacoes: [], feriados: [], ausencias: [], faltasJustificadas: [], ...troca,
});
// Um dia só, para olhar uma regra de cada vez (o resultado nunca é vazio)
const umDia = (d: DadosEspelho, data: string, hoje = HOJE) => montarEspelho(d, data, data, hoje).dias[0]!;

describe("montarEspelho: espelho de novembro de 2026 (Fabricio)", () => {
  // As marcações do PDF; nos sábados 07 e 21 ele fez 08:00 a 12:00
  const marcacoes: Marcacao[] = [
    ...dia("2026-11-03", "08:00", "11:59", "13:29", "18:02"),
    ...dia("2026-11-04", "07:54", "11:57", "13:29", "18:02"),
    ...dia("2026-11-05", "07:56", "12:00", "13:29", "17:59"),
    ...dia("2026-11-06", "08:27", "11:59", "13:30", "17:56"),
    ...dia("2026-11-07", "08:00", "12:00"),
    ...dia("2026-11-09", "07:50", "12:00", "13:34", "18:00"),
    ...dia("2026-11-10", "07:56", "12:02", "13:31", "17:59"),
    ...dia("2026-11-11", "07:52", "11:59", "13:32", "17:59"),
    ...dia("2026-11-12", "08:00", "11:59", "13:31", "18:00"),
    ...dia("2026-11-13", "08:30", "12:00", "13:30", "18:00"),
    ...dia("2026-11-16", "07:53", "11:59", "13:31", "17:55"),
    ...dia("2026-11-17", "07:57", "12:00", "13:30", "17:59"),
    ...dia("2026-11-18", "08:15", "11:59", "13:30", "17:58"),
    ...dia("2026-11-19", "08:00", "11:58", "13:31", "18:00"),
    ...dia("2026-11-21", "08:00", "12:00"),
    ...dia("2026-11-23", "07:57", "11:59", "13:31", "17:57"),
    ...dia("2026-11-24", "08:00", "11:58", "13:30", "18:00"),
    ...dia("2026-11-25", "08:00", "12:00", "13:32", "18:00"),
    ...dia("2026-11-26", "08:29", "11:59", "13:32", "17:59"),
    ...dia("2026-11-27", "08:30", "12:00", "13:30", "18:00"),
    ...dia("2026-11-30", "07:52", "12:00", "13:29", "18:01"),
  ];

  const espelho = montarEspelho(dados({ marcacoes, feriados: ["2026-11-02", "2026-11-15", "2026-11-20"] }), "2026-11-01", "2026-11-30", HOJE);

  it("bate com a linha TOTAIS do relógio", () => {
    const t = espelho.totais;
    assert.deepEqual(
      [t.trabalhado, t.faltas, t.extras, t.saldo, t.carga].map(minParaHhmm),
      ["167:34", "05:04", "04:38", "-00:26", "168:00"],
    );
  });

  it("traz os 30 dias, com marcações em ordem e o motivo de quem não tem carga", () => {
    assert.equal(espelho.dias.length, 30);
    const porData = (d: string) => espelho.dias.find((x) => x.data === d)!;
    assert.deepEqual(porData("2026-11-03").marcacoes, ["08:00", "11:59", "13:29", "18:02"]);
    assert.equal(porData("2026-11-02").semCarga, "FERIADO");
    assert.equal(porData("2026-11-03").semCarga, null);
    // Sábado sem marcação, com carga: falta do dia (02:00), e não um dia "sem carga"
    assert.deepEqual([porData("2026-11-14").semCarga, porData("2026-11-14").faltas], [null, 120]);
  });
});

describe("montarEspelho: dias sem carga", () => {
  it("férias e afastamento não geram falta, nas pontas e no meio do período", () => {
    const d = dados({ ausencias: [{ inicio: "2026-11-03", fim: "2026-11-05" }] });
    for (const data of ["2026-11-03", "2026-11-04", "2026-11-05"]) {
      assert.deepEqual([umDia(d, data).semCarga, umDia(d, data).faltas], ["AUSENCIA", 0], data);
    }
    assert.equal(umDia(d, "2026-11-06").semCarga, null); // o dia seguinte volta ao normal
  });

  it("falta justificada é abono: não deve horas; a injustificada deve", () => {
    const abonado = umDia(dados({ faltasJustificadas: ["2026-11-03"] }), "2026-11-03");
    assert.deepEqual([abonado.semCarga, abonado.faltas, abonado.saldo], ["ABONO", 0, 0]);
    const devendo = umDia(dados(), "2026-11-03"); // sem marcação e sem justificativa
    assert.deepEqual([devendo.semCarga, devendo.faltas, devendo.saldo], [null, 510, -510]);
  });

  it("dias antes da admissão não têm carga; o dia da admissão já tem", () => {
    const d = dados({ admissao: "2026-11-10" });
    assert.equal(umDia(d, "2026-11-09").semCarga, "ANTES_ADMISSAO");
    assert.equal(umDia(d, "2026-11-10").semCarga, null);
    assert.equal(umDia(d, "2026-11-10").faltas, 510);
  });

  it("feriado ganha de ausência e de admissão no motivo", () => {
    const d = dados({ feriados: ["2026-11-03"], ausencias: [{ inicio: "2026-11-01", fim: "2026-11-30" }] });
    assert.equal(umDia(d, "2026-11-03").semCarga, "FERIADO");
  });

  it("quem trabalha num dia sem carga recebe tudo como extras", () => {
    const feriado = umDia(dados({ feriados: ["2026-11-02"], marcacoes: dia("2026-11-02", "08:00", "12:00") }), "2026-11-02");
    assert.deepEqual([feriado.carga, feriado.extras, feriado.faltas, feriado.saldo], [0, 240, 0, 240]);
  });
});

describe("montarEspelho: hoje e o futuro", () => {
  it("amanhã e depois não são falta", () => {
    const d = dados();
    assert.deepEqual([umDia(d, "2026-12-22").semCarga, umDia(d, "2026-12-22").faltas], ["FUTURO", 0]);
  });

  it("hoje nunca tem falta, nem com marcação; só os extras já feitos contam", () => {
    assert.deepEqual([umDia(dados(), HOJE).semCarga, umDia(dados(), HOJE).faltas], ["FUTURO", 0]);
    const parcial = umDia(dados({ marcacoes: dia(HOJE, "08:00") }), HOJE); // segunda-feira, só a entrada
    assert.deepEqual([parcial.semCarga, parcial.incompleto, parcial.faltas, parcial.saldo], [null, true, 0, 0]);
    const longo = umDia(dados({ marcacoes: dia(HOJE, "08:00", "18:00") }), HOJE); // já passou da carga de 8h30
    assert.deepEqual([longo.faltas, longo.saldo], [0, 90]);
  });

  it("ontem sem marcação é falta", () => {
    assert.equal(umDia(dados(), "2026-12-18").faltas, 480); // sexta: carga de 8h
  });
});
