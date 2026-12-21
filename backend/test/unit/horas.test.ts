import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calcularDias,
  hhmmParaMin,
  minParaHhmm,
  totalizar,
  type Jornada,
  type Marcacao,
} from "../../src/shared/regras/horas.js";

// HORARIO 4 do espelho: dom folga, seg a qui 8:30, sex 8:00, sáb 2:00
const JORNADA: Jornada = [0, 510, 510, 510, 510, 480, 120];

// Dia com as quatro marcações (ou duas, nos sábados), como no espelho
// Calcula um único dia (o resultado de um intervalo de um dia nunca é vazio)
const umDia = (marcacoes: Marcacao[], data: string, feriados: string[] = []) =>
  calcularDias(JORNADA, marcacoes, data, data, feriados)[0]!;

const dia = (data: string, ...horas: string[]): Marcacao[] => horas.map((hora) => ({ data, hora }));

describe("hhmmParaMin / minParaHhmm", () => {
  it("converte nos dois sentidos", () => {
    assert.equal(hhmmParaMin("08:30"), 510);
    assert.equal(minParaHhmm(510), "08:30");
    assert.equal(minParaHhmm(-26), "-00:26");
    assert.equal(minParaHhmm(10054), "167:34"); // acima de 24h, como nos totais
  });
});

describe("calcularDias", () => {
  it("um dia: extras quando passa da carga, falta quando fica abaixo", () => {
    const extra = umDia(dia("2026-11-03", "08:00", "11:59", "13:29", "18:02"), "2026-11-03");
    assert.deepEqual([extra.trabalhado, extra.extras, extra.faltas, extra.saldo], [512, 2, 0, 2]);

    const falta = umDia(dia("2026-11-26", "08:29", "11:59", "13:32", "17:59"), "2026-11-26");
    assert.deepEqual([falta.trabalhado, falta.extras, falta.faltas, falta.saldo], [477, 0, 33, -33]);
  });

  it("dia com carga e sem marcação é falta do dia inteiro; folga e feriado ficam zerados", () => {
    const sabado = umDia([], "2026-11-14");
    const domingo = umDia([], "2026-11-01");
    const feriado = umDia([], "2026-11-02", ["2026-11-02"]);
    assert.deepEqual([sabado.carga, sabado.faltas, sabado.saldo], [120, 120, -120]);
    assert.deepEqual([domingo.carga, domingo.faltas, domingo.saldo], [0, 0, 0]);
    assert.deepEqual([feriado.carga, feriado.faltas, feriado.saldo], [0, 0, 0]);
  });

  it("número ímpar de marcações deixa o dia incompleto", () => {
    const d = umDia(dia("2026-11-03", "08:00", "11:59", "13:29"), "2026-11-03");
    assert.equal(d.incompleto, true);
    assert.equal(d.trabalhado, 239); // só o primeiro par conta
  });

  it("não depende da ordem em que as marcações chegam", () => {
    const d = umDia(dia("2026-11-03", "18:02", "08:00", "13:29", "11:59"), "2026-11-03");
    assert.equal(d.trabalhado, 512);
  });
});

describe("espelho de novembro de 2026 (Fabricio)", () => {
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
  // Feriados do mês no espelho: 02, 15 (domingo) e 20
  const feriados = ["2026-11-02", "2026-11-15", "2026-11-20"];

  it("bate com a linha TOTAIS do relógio", () => {
    const totais = totalizar(calcularDias(JORNADA, marcacoes, "2026-11-01", "2026-11-30", feriados));
    assert.equal(minParaHhmm(totais.trabalhado), "167:34");
    assert.equal(minParaHhmm(totais.faltas), "05:04");
    assert.equal(minParaHhmm(totais.extras), "04:38");
    assert.equal(minParaHhmm(totais.saldo), "-00:26");
    assert.equal(minParaHhmm(totais.carga), "168:00");
  });
});
