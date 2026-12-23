import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Perfil } from "../../src/modules/auth/interfaces/auth.interfaces.js";
import { CalendarioService } from "../../src/modules/calendario/services/calendario.service.js";
import { fontesDo, montarCalendario, type DadosCalendario, type Fontes } from "../../src/shared/regras/calendario.js";
import { hojeNoBrasil } from "../../src/shared/regras/datas.js";

// Um pouco de tudo em dezembro; as férias começam em novembro
const DADOS: DadosCalendario = {
  feriados: [{ data: "2026-12-25", nome: "Natal" }],
  reunioes: [
    { id: 2, titulo: "Fechamento", data: "2026-12-10", horaInicio: "14:00", horaFim: "15:00", local: null },
    { id: 1, titulo: "Planejamento", data: "2026-12-10", horaInicio: "09:00", horaFim: "10:00", local: "Sala 1" },
  ],
  ausencias: [
    { tipo: "FERIAS", inicio: "2026-11-20", fim: "2026-12-09", colaboradorNome: "Bruno", motivo: null },
    { tipo: "AFASTAMENTO", inicio: "2026-12-10", fim: "2026-12-12", colaboradorNome: "Ana", motivo: "Cirurgia" },
  ],
  exames: [{ colaboradorNome: "Carla", vencimento: "2026-12-10" }],
};
const tipos = (perfil: Perfil) => montarCalendario(DADOS, fontesDo(perfil)).map((i) => i.tipo);

describe("fontesDo", () => {
  it("segue a tabela de quem vê o quê", () => {
    const tabela: Record<Perfil, Fontes> = {
      ADMIN: { ferias: true, afastamentos: true, motivo: true, exames: true, reunioes: "TODAS" },
      RH: { ferias: true, afastamentos: true, motivo: true, exames: true, reunioes: "TODAS" },
      GESTOR: { ferias: true, afastamentos: true, motivo: false, exames: false, reunioes: "TODAS" },
      FINANCEIRO: { ferias: true, afastamentos: true, motivo: false, exames: false, reunioes: "CONVIDADO" },
      FUNCIONARIO: { ferias: true, afastamentos: false, motivo: false, exames: false, reunioes: "CONVIDADO" },
    };
    for (const [perfil, fontes] of Object.entries(tabela)) assert.deepEqual(fontesDo(perfil as Perfil), fontes, perfil);
  });
});

describe("montarCalendario", () => {
  it("ordena por dia; no mesmo dia, reuniões pela hora e depois as pessoas", () => {
    const itens = montarCalendario(DADOS, fontesDo("ADMIN"));
    assert.deepEqual(
      itens.map((i) => [i.inicio, i.tipo, i.titulo, i.colaboradorNome]),
      [
        ["2026-11-20", "FERIAS", "Férias", "Bruno"],
        ["2026-12-10", "REUNIAO", "Planejamento", undefined],
        ["2026-12-10", "REUNIAO", "Fechamento", undefined],
        ["2026-12-10", "AFASTAMENTO", "Afastamento", "Ana"],
        ["2026-12-10", "EXAME", "Vencimento do exame", "Carla"],
        ["2026-12-25", "FERIADO", "Natal", undefined],
      ],
    );
  });

  it("a ausência que começa no mês anterior mantém as datas; quem corta é a tela", () => {
    const ferias = montarCalendario(DADOS, fontesDo("FUNCIONARIO")).find((i) => i.tipo === "FERIAS")!;
    assert.equal(ferias.inicio, "2026-11-20");
    assert.equal(ferias.fim, "2026-12-09");
  });

  it("a reunião leva o id, as horas e o local", () => {
    const reuniao = montarCalendario(DADOS, fontesDo("GESTOR")).find((i) => i.eventoId === 1)!;
    assert.deepEqual(reuniao, {
      tipo: "REUNIAO", inicio: "2026-12-10", fim: "2026-12-10", titulo: "Planejamento",
      eventoId: 1, horaInicio: "09:00", horaFim: "10:00", local: "Sala 1",
    });
  });

  it("o motivo só sai para ADMIN e RH; nos outros perfis nem aparece no item", () => {
    for (const perfil of ["ADMIN", "RH"] as const) {
      const afastamento = montarCalendario(DADOS, fontesDo(perfil)).find((i) => i.tipo === "AFASTAMENTO")!;
      assert.equal(afastamento.motivo, "Cirurgia", perfil);
    }
    for (const perfil of ["GESTOR", "FINANCEIRO", "FUNCIONARIO"] as const) {
      for (const item of montarCalendario(DADOS, fontesDo(perfil))) assert.equal("motivo" in item, false, perfil);
    }
  });

  it("cada perfil recebe só os tipos que pode ver, mesmo que os dados tragam mais", () => {
    assert.deepEqual(new Set(tipos("RH")), new Set(["FERIADO", "REUNIAO", "FERIAS", "AFASTAMENTO", "EXAME"]));
    assert.deepEqual(new Set(tipos("GESTOR")), new Set(["FERIADO", "REUNIAO", "FERIAS", "AFASTAMENTO"]));
    assert.deepEqual(new Set(tipos("FINANCEIRO")), new Set(["FERIADO", "REUNIAO", "FERIAS", "AFASTAMENTO"]));
    assert.deepEqual(new Set(tipos("FUNCIONARIO")), new Set(["FERIADO", "REUNIAO", "FERIAS"]));
  });
});

describe("CalendarioService", () => {
  // Repository falso: guarda o que recebeu e devolve os dados de dezembro
  function montar() {
    const recebido: { de?: string; ate?: string; fontes?: Fontes; usuarioId?: number; chamado: boolean } = { chamado: false };
    const service = new CalendarioService({
      async listar(de, ate, fontes, usuarioId) {
        Object.assign(recebido, { de, ate, fontes, usuarioId, chamado: true });
        return DADOS;
      },
    });
    return { service, recebido };
  }

  it("passa ao banco os limites do mês, as fontes do perfil e quem pediu", async () => {
    const { service, recebido } = montar();
    const itens = await service.listar({ mes: "2026-02" }, { id: 7, perfil: "FUNCIONARIO" });
    assert.equal(recebido.de, "2026-02-01");
    assert.equal(recebido.ate, "2026-02-28");
    assert.deepEqual(recebido.fontes, fontesDo("FUNCIONARIO"));
    assert.equal(recebido.usuarioId, 7);
    assert.equal(itens.some((i) => i.tipo === "AFASTAMENTO" || i.tipo === "EXAME"), false);
  });

  it("sem o mês, usa o mês atual", async () => {
    const { service, recebido } = montar();
    await service.listar({}, { id: 1, perfil: "ADMIN" });
    assert.equal(recebido.de, `${hojeNoBrasil().slice(0, 7)}-01`);
  });

  it("mês inválido responde 400 sem consultar o banco", async () => {
    for (const mes of ["2026-13", "2026-1", "dezembro", ["2026-12", "2026-11"]]) {
      const { service, recebido } = montar();
      await assert.rejects(service.listar({ mes }, { id: 1, perfil: "ADMIN" }), { status: 400, codigo: "VALIDACAO_INVALIDA" });
      assert.equal(recebido.chamado, false);
    }
  });
});
