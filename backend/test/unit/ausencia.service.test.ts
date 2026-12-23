import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Ausencia, IAusenciaRepository } from "../../src/modules/ausencia/interfaces/ausencia.interfaces.js";
import { AusenciaService } from "../../src/modules/ausencia/services/ausencia.service.js";
import type { ConferenciaAusencia } from "../../src/shared/regras/ausencias.js";

const DADOS = { colaboradorId: 1, tipo: "FERIAS", inicio: "2026-07-01", fim: "2026-07-30" };
const AUSENCIA: Ausencia = {
  id: 1, colaboradorId: 1, colaboradorNome: "Ana Souza", tipo: "FERIAS",
  inicio: "2026-07-01", fim: "2026-07-30", motivo: "Viagem",
};
const LIVRE: ConferenciaAusencia = { admissao: "2025-01-10", sobrepoe: false, temFalta: false };

// Repository falso: a ausência existe e o banco devolve "conferencia" na transação.
// "gravou" diz se a gravação passou pela regra do service
function montar(conferencia = LIVRE, trocas: Partial<IAusenciaRepository> = {}) {
  const estado = { gravou: false };
  const repository: IAusenciaRepository = {
    async listar() { return [AUSENCIA]; },
    async buscarPorId() { return AUSENCIA; },
    async criar(_dados, _usuarioId, validar) {
      validar(conferencia);
      estado.gravou = true;
      return AUSENCIA;
    },
    async editar(_id, _dados, _usuarioId, validar) {
      validar(conferencia);
      estado.gravou = true;
      return AUSENCIA;
    },
    async excluir() { return true; },
    ...trocas,
  };
  return { service: new AusenciaService(repository), estado };
}

describe("AusenciaService", () => {
  it("devolve os dias contados, com o primeiro e o último", async () => {
    const { service } = montar();
    assert.equal((await service.criar(DADOS, 1)).dias, 30);
  });

  it("aceita ausência de um dia só e recusa fim antes do início", async () => {
    const { service } = montar();
    await service.criar({ ...DADOS, fim: DADOS.inicio }, 1);
    await assert.rejects(service.criar({ ...DADOS, fim: "2026-06-30" }, 1), {
      status: 400, message: "O fim não pode ser antes do início.",
    });
  });

  it("recusa início mais de um ano à frente e tipo inválido, sem ir ao banco", async () => {
    const { service } = montar(LIVRE, { criar: () => assert.fail("não deveria gravar") });
    for (const dados of [{ ...DADOS, inicio: "2999-01-01", fim: "2999-01-10" }, { ...DADOS, tipo: "LICENCA" }]) {
      await assert.rejects(service.criar(dados, 1), { status: 400, codigo: "VALIDACAO_INVALIDA" });
    }
  });

  it("recusa colaborador inexistente, início antes da admissão e sobreposição, sem gravar", async () => {
    const casos = [
      [{ admissao: null, sobrepoe: false, temFalta: false }, { status: 400, codigo: "COLABORADOR_INVALIDO" }],
      [{ admissao: "2026-08-01", sobrepoe: false, temFalta: false }, { status: 400, codigo: "ANTES_DA_ADMISSAO" }],
      [{ admissao: "2025-01-10", sobrepoe: true, temFalta: false }, { status: 409, codigo: "AUSENCIA_SOBREPOSTA" }],
      [{ admissao: "2025-01-10", sobrepoe: false, temFalta: true }, { status: 409, codigo: "FALTA_NO_PERIODO" }],
    ] as const;

    for (const [conferencia, esperado] of casos) {
      const { service, estado } = montar(conferencia);
      await assert.rejects(service.criar(DADOS, 1), esperado);
      await assert.rejects(service.editar("1", DADOS, 1), esperado);
      assert.equal(estado.gravou, false, esperado.codigo);
    }
  });

  it("esconde o motivo do GESTOR, na lista e no detalhe", async () => {
    const { service } = montar();
    const [daLista] = await service.listar({}, "GESTOR");
    assert.equal("motivo" in daLista!, false);
    assert.equal("motivo" in (await service.buscarPorId("1", "GESTOR")), false);
    assert.equal((await service.buscarPorId("1", "RH")).motivo, "Viagem");
  });

  it("responde 404 quando a ausência não existe", async () => {
    const { service } = montar(LIVRE, {
      async buscarPorId() { return null; },
      async editar() { return null; },
      async excluir() { return false; },
    });
    const esperado = { status: 404, codigo: "AUSENCIA_NAO_ENCONTRADA" };

    await assert.rejects(service.buscarPorId("9", "ADMIN"), esperado);
    await assert.rejects(service.editar("9", DADOS, 1), esperado);
    await assert.rejects(service.excluir("9", 1), esperado);
  });

  it("valida os filtros", async () => {
    const { service } = montar();
    await assert.rejects(service.listar({ tipo: "LICENCA" }, "RH"), { status: 400 });
    await assert.rejects(service.listar({ colaboradorId: "abc" }, "RH"), { status: 400 });
  });
});
