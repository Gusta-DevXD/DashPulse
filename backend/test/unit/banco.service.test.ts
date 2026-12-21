import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AppError } from "../../src/shared/errors/app-error.js";
import { hojeNoBrasil, somarDias } from "../../src/shared/regras/datas.js";
import type { Ajuste, ConferenciaAjuste, DadosBanco, IBancoRepository } from "../../src/modules/banco/interfaces/banco.interfaces.js";
import { BancoService } from "../../src/modules/banco/services/banco.service.js";
import type { Espelho } from "../../src/modules/horas/interfaces/horas.interfaces.js";

const hoje = hojeNoBrasil();
const ontem = somarDias(hoje, -1);
const ajuste = (troca: object = {}) => ({ colaboradorId: 3, data: hoje, minutos: 60, tipo: "AJUSTE", motivo: "Pagamento de horas", ...troca });

function montar(dados: DadosBanco | null, conferencia: ConferenciaAjuste = { existe: true, desde: ontem, saldoInicialExiste: false }) {
  const pedidos: [number, string, string][] = [];
  const repository: IBancoRepository = {
    async dadosDoBanco() { return dados; },
    async colaboradorDoUsuario() { return 3; },
    async definirInicio() { return true; },
    async listarAjustes() { return []; },
    async criarAjuste(d, _u, validar) { validar(conferencia); return { id: 1, ...d } as Ajuste; },
    async excluirAjuste() { return true; },
  };
  const espelho = async (id: number, de: string, ate: string) => {
    pedidos.push([id, de, ate]);
    return { dias: [{ data: ontem, saldo: -480 }] } as unknown as Espelho;
  };
  return { service: new BancoService(repository, espelho), pedidos };
}

const rejeita = (p: Promise<unknown>, status: number, codigo: string) =>
  assert.rejects(p, (e: unknown) => e instanceof AppError && e.status === status && e.codigo === codigo);

describe("BancoService", () => {
  it("soma o espelho (até ontem) e os ajustes", async () => {
    const { service, pedidos } = montar({ nome: "Ana", desde: ontem, ajustes: [{ id: 1, colaboradorId: 3, data: ontem, minutos: 100, tipo: "SALDO_INICIAL", motivo: "x" }] });
    const r = await service.banco({ colaboradorId: "3" });
    assert.deepEqual([r.saldoDias, r.saldoAjustes, r.saldo, r.ate], [-480, 100, -380, ontem]);
    assert.deepEqual(pedidos, [[3, ontem, ontem]]);
  });

  it("início hoje: não lê o espelho, só os ajustes", async () => {
    const { service, pedidos } = montar({ nome: "Ana", desde: hoje, ajustes: [] });
    assert.equal((await service.banco({ colaboradorId: "3" })).saldo, 0);
    assert.equal(pedidos.length, 0);
  });

  it("sem início do controle responde 409", async () => {
    await rejeita(montar({ nome: "Ana", desde: null, ajustes: [] }).service.banco({ colaboradorId: "3" }), 409, "SEM_INICIO_CONTROLE");
  });

  it("colaborador inexistente responde 404", async () => {
    await rejeita(montar(null).service.banco({ colaboradorId: "3" }), 404, "COLABORADOR_NAO_ENCONTRADO");
  });

  it("valida o lançamento", async () => {
    const { service } = montar(null);
    await rejeita(service.criarAjuste(ajuste({ minutos: 0 }), 1), 400, "VALIDACAO_INVALIDA");
    await rejeita(service.criarAjuste(ajuste({ minutos: 1441 }), 1), 400, "VALIDACAO_INVALIDA");
    await rejeita(service.criarAjuste(ajuste({ minutos: 1.5 }), 1), 400, "VALIDACAO_INVALIDA");
    await rejeita(service.criarAjuste(ajuste({ motivo: " " }), 1), 400, "VALIDACAO_INVALIDA");
    await rejeita(service.criarAjuste(ajuste({ tipo: "OUTRO" }), 1), 400, "VALIDACAO_INVALIDA");
    await rejeita(service.criarAjuste(ajuste({ data: somarDias(hoje, 1) }), 1), 400, "VALIDACAO_INVALIDA");
  });

  it("regras do lançamento: início definido, não anterior a ele, um saldo inicial só", async () => {
    await rejeita(montar(null, { existe: false, desde: null, saldoInicialExiste: false }).service.criarAjuste(ajuste(), 1), 400, "COLABORADOR_INVALIDO");
    await rejeita(montar(null, { existe: true, desde: null, saldoInicialExiste: false }).service.criarAjuste(ajuste(), 1), 409, "SEM_INICIO_CONTROLE");
    await rejeita(montar(null).service.criarAjuste(ajuste({ data: somarDias(ontem, -1) }), 1), 400, "ANTES_DO_INICIO");
    const repetido = montar(null, { existe: true, desde: ontem, saldoInicialExiste: true });
    await rejeita(repetido.service.criarAjuste(ajuste({ tipo: "SALDO_INICIAL" }), 1), 409, "SALDO_INICIAL_REPETIDO");
    assert.equal((await repetido.service.criarAjuste(ajuste(), 1)).minutos, 60); // ajuste comum passa
  });

  it("início do controle não pode ser futuro", async () => {
    await rejeita(montar(null).service.definirInicio("3", { data: somarDias(hoje, 1) }, 1), 400, "VALIDACAO_INVALIDA");
  });
});
