import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ConferenciaFalta, Falta, IFaltaRepository } from "../../src/modules/falta/interfaces/falta.interfaces.js";
import { FaltaService } from "../../src/modules/falta/services/falta.service.js";

const DADOS = { colaboradorId: 1, data: "2026-04-10", justificada: false };
const FALTA: Falta = { id: 1, colaboradorId: 1, colaboradorNome: "Ana Souza", data: "2026-04-10", justificada: false, motivo: "Atestado" };
const LIVRE: ConferenciaFalta = { admissao: "2025-01-10", duplicada: false, emAusencia: false };

// Repository falso: a falta existe e o banco devolve "conferencia" na transação.
// "gravou" diz se a gravação passou pela regra do service
function montar(conferencia = LIVRE, trocas: Partial<IFaltaRepository> = {}) {
  const estado = { gravou: false };
  const repository: IFaltaRepository = {
    async listar() { return [FALTA]; },
    async buscarPorId() { return FALTA; },
    async criar(_dados, _usuarioId, validar) {
      validar(conferencia);
      estado.gravou = true;
      return FALTA;
    },
    async editar(_id, _dados, _usuarioId, validar) {
      validar(conferencia);
      estado.gravou = true;
      return FALTA;
    },
    async excluir() { return true; },
    ...trocas,
  };
  return { service: new FaltaService(repository), estado };
}

describe("FaltaService", () => {
  it("grava uma falta válida, justificada ou não", async () => {
    const { service, estado } = montar();
    await service.criar(DADOS, 1);
    await service.criar({ ...DADOS, justificada: true, motivo: "Atestado" }, 1);
    assert.equal(estado.gravou, true);
  });

  it("recusa data futura, justificada ausente e data inválida, sem ir ao banco", async () => {
    const { service } = montar(LIVRE, { criar: () => assert.fail("não deveria gravar") });
    const invalidas = [
      { ...DADOS, data: "2999-01-01" },
      { colaboradorId: 1, data: "2026-04-10" },
      { ...DADOS, justificada: "sim" },
      { ...DADOS, data: "10/04/2026" },
    ];
    for (const dados of invalidas) {
      await assert.rejects(service.criar(dados, 1), { status: 400, codigo: "VALIDACAO_INVALIDA" });
    }
  });

  it("recusa colaborador inexistente, antes da admissão, repetida e em ausência, sem gravar", async () => {
    const casos = [
      [{ admissao: null, duplicada: false, emAusencia: false }, { status: 400, codigo: "COLABORADOR_INVALIDO" }],
      [{ admissao: "2026-08-01", duplicada: false, emAusencia: false }, { status: 400, codigo: "ANTES_DA_ADMISSAO" }],
      [{ admissao: "2025-01-10", duplicada: true, emAusencia: false }, { status: 409, codigo: "FALTA_DUPLICADA" }],
      [{ admissao: "2025-01-10", duplicada: false, emAusencia: true }, { status: 409, codigo: "FALTA_EM_AUSENCIA" }],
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
    assert.equal((await service.buscarPorId("1", "RH")).motivo, "Atestado");
  });

  it("responde 404 quando a falta não existe", async () => {
    const { service } = montar(LIVRE, {
      async buscarPorId() { return null; },
      async editar() { return null; },
      async excluir() { return false; },
    });
    const esperado = { status: 404, codigo: "FALTA_NAO_ENCONTRADA" };

    await assert.rejects(service.buscarPorId("9", "ADMIN"), esperado);
    await assert.rejects(service.editar("9", DADOS, 1), esperado);
    await assert.rejects(service.excluir("9", 1), esperado);
  });

  it("valida os filtros e converte justificada de texto para booleano", async () => {
    let recebido: unknown;
    const { service } = montar(LIVRE, { async listar(filtro) { recebido = filtro; return []; } });
    await service.listar({ justificada: "true" }, "RH");
    assert.deepEqual(recebido, { justificada: true });
    await assert.rejects(service.listar({ justificada: "talvez" }, "RH"), { status: 400 });
    await assert.rejects(service.listar({ colaboradorId: "abc" }, "RH"), { status: 400 });
  });
});
