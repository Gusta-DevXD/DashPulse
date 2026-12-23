import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { RegistroDoUsuario } from "../../src/modules/meu/interfaces/meu.interfaces.js";
import { MeuService } from "../../src/modules/meu/services/meu.service.js";
import { hojeNoBrasil, somarDias } from "../../src/shared/regras/datas.js";

// Datas relativas a hoje, para o teste não envelhecer
const hoje = hojeNoBrasil();

// Admitida há 400 dias: um período completo e outro em formação
const registro = (troca: Partial<RegistroDoUsuario> = {}): RegistroDoUsuario => ({
  colaboradorId: 1,
  ativo: true,
  cadastro: {
    nome: "Ana Souza", cargo: "Analista", dataAdmissao: somarDias(hoje, -400),
    tipoContrato: "CLT", dataFim: null, salario: "3000.00",
  },
  ferias: [],
  faltas: [],
  vencimentoExame: null,
  vales: [],
  ...troca,
});

const servico = (dados: RegistroDoUsuario | null) => new MeuService({ buscar: async () => dados });
const saldos = async (dados: RegistroDoUsuario) =>
  (await servico(dados).dados(7)).ferias.periodos.map((p) => [p.completo, p.diasRestantes]);

describe("meus dados", () => {
  it("sem colaborador ligado: 404 nas duas consultas", async () => {
    const erro = { status: 404, codigo: "SEM_COLABORADOR" };
    await assert.rejects(servico(null).dados(7), erro);
    await assert.rejects(servico(null).pendencias(7, {}), erro);
  });

  it("saldo dos períodos com prazo aberto; a falta injustificada reduz o direito", async () => {
    assert.deepEqual(await saldos(registro()), [[true, 30], [false, 30]]);

    const faltas = (justificada: boolean) =>
      Array.from({ length: 6 }, (_, i) => ({ data: somarDias(hoje, -390 + i), justificada, motivo: null }));
    assert.deepEqual((await saldos(registro({ faltas: faltas(true) })))[0], [true, 30]);
    assert.deepEqual((await saldos(registro({ faltas: faltas(false) })))[0], [true, 24]);
  });

  it("período com o prazo vencido fica de fora", async () => {
    const antigo = registro();
    antigo.cadastro.dataAdmissao = somarDias(hoje, -1500); // uns 4 anos sem férias lançadas
    const { periodos } = (await servico(antigo).dados(7)).ferias;
    assert.ok(periodos.length <= 3);
    assert.ok(periodos.every((p) => p.limite >= hoje));
  });

  it("período sem saldo sai da lista, e o histórico conta os dias", async () => {
    const gozadas = { inicio: somarDias(hoje, -30), fim: somarDias(hoje, -1) };
    const { ferias } = await servico(registro({ ferias: [gozadas] })).dados(7);
    assert.deepEqual(ferias.periodos.map((p) => p.completo), [false]);
    assert.deepEqual(ferias.historico, [{ ...gozadas, dias: 30 }]);
  });

  it("estágio e colaborador inativo não têm saldo", async () => {
    const estagio = registro();
    estagio.cadastro.tipoContrato = "ESTAGIO";
    assert.deepEqual(await saldos(estagio), []);
    assert.deepEqual(await saldos(registro({ ativo: false })), []);
  });

  it("pendências: valida o prazo, inclui o próprio exame e nada para inativo", async () => {
    await assert.rejects(servico(registro()).pendencias(7, { dias: "0" }), { status: 400 });

    const comExame = registro({ vencimentoExame: somarDias(hoje, 5) });
    const tipos = (await servico(comExame).pendencias(7, { dias: "30" })).map((p) => p.tipo);
    assert.deepEqual(tipos, ["EXAME"]);
    assert.deepEqual(await servico({ ...comExame, ativo: false }).pendencias(7, {}), []);
  });
});
