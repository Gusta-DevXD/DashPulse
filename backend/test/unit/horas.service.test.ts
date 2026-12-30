import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AppError } from "../../src/shared/errors/app-error.js";
import type { DadosBrutos, IHorasRepository } from "../../src/modules/horas/interfaces/horas.interfaces.js";
import { HorasService } from "../../src/modules/horas/services/horas.service.js";

const FILTRO = { colaboradorId: "3", de: "2026-11-03", ate: "2026-11-04" };
const DADOS: DadosBrutos = {
  colaborador: { id: 3, nome: "Fabricio", ativo: true, admissao: "2025-09-15", horario: { id: 1, nome: "Horário 4", jornada: [0, 510, 510, 510, 510, 480, 120] } },
  marcacoes: [
    { data: "2026-11-03", hora: "08:00" }, { data: "2026-11-03", hora: "11:59" },
    { data: "2026-11-03", hora: "13:29" }, { data: "2026-11-03", hora: "18:02" },
  ],
  feriados: [], ausencias: [], faltasJustificadas: [],
};

// Repository falso: "dados" é o que o banco devolve; "colaboradorDoUsuario" o vínculo do usuário
function montar(dados: DadosBrutos | null = DADOS, colaboradorDoUsuario: number | null = 3, equipe: DadosBrutos[] = []) {
  const lidos: number[] = [];
  const periodos: string[][] = [];
  const repository: IHorasRepository = {
    async dadosDoEspelho(id) { lidos.push(id); return dados; },
    async dadosDaEquipe(de, ate) { periodos.push([de, ate]); return equipe; },
    async colaboradorDoUsuario() { return colaboradorDoUsuario; },
  };
  return { service: new HorasService(repository), lidos, periodos };
}

const rejeita = (promessa: Promise<unknown>, status: number, codigo: string) =>
  assert.rejects(promessa, (e: unknown) => e instanceof AppError && e.status === status && e.codigo === codigo);

describe("HorasService.espelho", () => {
  it("monta o espelho com os dois dias e os totais", async () => {
    const { service } = montar();
    const espelho = await service.espelho(FILTRO);
    assert.deepEqual(espelho.colaborador, { id: 3, nome: "Fabricio" });
    assert.deepEqual(espelho.horario, { id: 1, nome: "Horário 4" });
    assert.deepEqual([espelho.de, espelho.ate, espelho.dias.length], ["2026-11-03", "2026-11-04", 2]);
    // 03/11 (terça) trabalhou 08:32, +2; 04/11 (quarta) está sem marcação: falta do dia
    assert.deepEqual([espelho.dias[0]!.extras, espelho.dias[1]!.faltas], [2, 510]);
  });

  it("colaborador inexistente dá 404; sem horário dá 409", async () => {
    await rejeita(montar(null).service.espelho(FILTRO), 404, "COLABORADOR_NAO_ENCONTRADO");
    const semHorario = { ...DADOS, colaborador: { ...DADOS.colaborador, horario: null } };
    await rejeita(montar(semHorario).service.espelho(FILTRO), 409, "COLABORADOR_SEM_HORARIO");
  });

  it("filtro inválido dá 400 sem ir ao banco", async () => {
    const { service, lidos } = montar();
    const ruins = [
      {},
      { ...FILTRO, colaboradorId: undefined },
      { ...FILTRO, colaboradorId: "abc" },
      { ...FILTRO, de: "04/11/2026" }, // formato errado não pode virar 500
      { ...FILTRO, ate: "04/11/2026" },
      { ...FILTRO, de: "2026-11-05" }, // depois do fim
      { ...FILTRO, de: "2025-01-01" }, // mais de 366 dias
    ];
    for (const ruim of ruins) await rejeita(service.espelho(ruim), 400, "VALIDACAO_INVALIDA");
    assert.deepEqual(lidos, []);
  });
});

describe("HorasService.meuEspelho", () => {
  it("usa o colaborador do usuário e ignora o colaboradorId da URL", async () => {
    const { service, lidos } = montar(DADOS, 7);
    await service.meuEspelho(10, { ...FILTRO, colaboradorId: "99" });
    assert.deepEqual(lidos, [7]);
  });

  it("usuário sem colaborador ligado dá 404", async () => {
    await rejeita(montar(DADOS, null).service.meuEspelho(10, FILTRO), 404, "SEM_COLABORADOR");
  });

  it("período inválido dá 400", async () => {
    await rejeita(montar().service.meuEspelho(10, { de: "2026-11-05", ate: "2026-11-03" }), 400, "VALIDACAO_INVALIDA");
  });
});

describe("HorasService.espelhoDaEquipe", () => {
  const SEM_HORARIO: DadosBrutos = { ...DADOS, colaborador: { id: 4, nome: "Bia", ativo: false, admissao: "2026-01-05", horario: null }, marcacoes: [] };

  it("lê o mês inteiro e dá a cada um os mesmos números do espelho individual", async () => {
    const { service, periodos } = montar(DADOS, 3, [DADOS]);
    const equipe = await service.espelhoDaEquipe({ mes: "2026-11" });
    assert.deepEqual(periodos, [["2026-11-01", "2026-11-30"]]);
    assert.deepEqual([equipe.mes, equipe.de, equipe.ate], ["2026-11", "2026-11-01", "2026-11-30"]);

    const individual = await service.espelho({ colaboradorId: "3", de: "2026-11-01", ate: "2026-11-30" });
    assert.deepEqual(equipe.colaboradores, [{
      colaborador: { id: 3, nome: "Fabricio", ativo: true },
      horario: { id: 1, nome: "Horário 4" },
      dias: individual.dias,
      totais: individual.totais,
    }]);
  });

  it("quem não tem horário vem sem horas e não derruba os outros", async () => {
    const { colaboradores } = await montar(DADOS, 3, [SEM_HORARIO, DADOS]).service.espelhoDaEquipe({ mes: "2026-11" });
    assert.deepEqual(colaboradores[0], { colaborador: { id: 4, nome: "Bia", ativo: false }, horario: null, dias: [], totais: null });
    assert.equal(colaboradores[1]!.dias.length, 30);
  });

  it("mês ausente ou inválido dá 400 sem ir ao banco", async () => {
    const { service, periodos } = montar();
    for (const ruim of [{}, { mes: "" }, { mes: "2026-13" }, { mes: "11/2026" }, { mes: ["2026-11", "2026-12"] }]) {
      await rejeita(service.espelhoDaEquipe(ruim), 400, "VALIDACAO_INVALIDA");
    }
    assert.deepEqual(periodos, []);
  });
});
