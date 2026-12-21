import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AppError } from "../../src/shared/errors/app-error.js";
import { hojeNoBrasil, somarDias } from "../../src/shared/regras/datas.js";
import type { ConferenciaMarcacao, IMarcacaoRepository, Marcacao } from "../../src/modules/marcacao/interfaces/marcacao.interfaces.js";
import { MarcacaoService } from "../../src/modules/marcacao/services/marcacao.service.js";

const DADOS = { colaboradorId: 1, data: "2026-04-10", hora: "08:00" };
const MARCACAO: Marcacao = { id: 1, colaboradorId: 1, colaboradorNome: "Ana Souza", data: "2026-04-10", hora: "08:00", origem: "MANUAL" };
const LIVRE: ConferenciaMarcacao = { admissao: "2025-01-10", duplicada: false };

// Repository falso: a marcação existe e o banco devolve "conferencia" na transação.
// "gravou" diz se a gravação passou pela regra do service
function montar(conferencia = LIVRE, trocas: Partial<IMarcacaoRepository> = {}) {
  const estado = { gravou: false, filtro: undefined as unknown };
  const repository: IMarcacaoRepository = {
    async listar(filtro) { estado.filtro = filtro; return [MARCACAO]; },
    async buscarPorId() { return MARCACAO; },
    async criar(_dados, _usuarioId, validar) { validar(conferencia); estado.gravou = true; return MARCACAO; },
    async editar(_id, _dados, _usuarioId, validar) { validar(conferencia); estado.gravou = true; return MARCACAO; },
    async excluir() { return true; },
    ...trocas,
  };
  return { service: new MarcacaoService(repository), estado };
}

const rejeita = (promessa: Promise<unknown>, status: number, codigo: string) =>
  assert.rejects(promessa, (e: unknown) => e instanceof AppError && e.status === status && e.codigo === codigo);

describe("MarcacaoService: dados", () => {
  it("grava uma marcação válida, inclusive nos extremos do dia", async () => {
    const { service, estado } = montar();
    await service.criar(DADOS, 1);
    await service.criar({ ...DADOS, hora: "00:00" }, 1);
    await service.criar({ ...DADOS, hora: "23:59" }, 1);
    assert.equal(estado.gravou, true);
  });

  it("recusa dados inválidos sem chegar ao banco", async () => {
    const { service, estado } = montar();
    const amanha = somarDias(hojeNoBrasil(), 1);
    const ruins = [
      undefined,
      {},
      { ...DADOS, hora: "24:00" },
      { ...DADOS, hora: "8:30" },
      { ...DADOS, hora: "12:60" },
      { ...DADOS, hora: 800 },
      { ...DADOS, data: "10/04/2026" },
      { ...DADOS, data: amanha },
      { ...DADOS, colaboradorId: 0 },
      { ...DADOS, colaboradorId: "1" },
    ];
    for (const ruim of ruins) await rejeita(service.criar(ruim, 1), 400, "VALIDACAO_INVALIDA");
    assert.equal(estado.gravou, false);
  });

  it("aceita marcação de hoje", async () => {
    const { service } = montar();
    await service.criar({ ...DADOS, data: hojeNoBrasil() }, 1);
  });
});

describe("MarcacaoService: o que o banco encontra", () => {
  it("colaborador inexistente dá 400", async () => {
    const { service } = montar({ admissao: null, duplicada: false });
    await rejeita(service.criar(DADOS, 1), 400, "COLABORADOR_INVALIDO");
  });

  it("antes da admissão dá 400; no dia da admissão pode", async () => {
    const { service } = montar({ admissao: "2026-04-10", duplicada: false });
    await service.criar(DADOS, 1);
    await rejeita(service.criar({ ...DADOS, data: "2026-04-09" }, 1), 400, "ANTES_DA_ADMISSAO");
    await rejeita(service.editar(1, { data: "2026-04-09", hora: "08:00" }, 1), 400, "ANTES_DA_ADMISSAO");
  });

  it("batida repetida dá 409, na criação e na edição", async () => {
    const { service } = montar({ admissao: "2025-01-10", duplicada: true });
    await rejeita(service.criar(DADOS, 1), 409, "MARCACAO_REPETIDA");
    await rejeita(service.editar(1, { data: DADOS.data, hora: DADOS.hora }, 1), 409, "MARCACAO_REPETIDA");
  });

  it("marcação que não existe dá 404 ao buscar, editar e excluir", async () => {
    const { service } = montar(LIVRE, { async buscarPorId() { return null; }, async editar() { return null; }, async excluir() { return false; } });
    await rejeita(service.buscarPorId(1), 404, "MARCACAO_NAO_ENCONTRADA");
    await rejeita(service.editar(1, { data: DADOS.data, hora: DADOS.hora }, 1), 404, "MARCACAO_NAO_ENCONTRADA");
    await rejeita(service.excluir(1, 1), 404, "MARCACAO_NAO_ENCONTRADA");
  });

  it("id inválido dá 400", async () => {
    const { service } = montar();
    for (const id of ["abc", "0", "-1", "1.5"]) await rejeita(service.buscarPorId(id), 400, "VALIDACAO_INVALIDA");
  });
});

describe("MarcacaoService: lista", () => {
  it("repassa o filtro já validado", async () => {
    const { service, estado } = montar();
    await service.listar({ colaboradorId: "3", de: "2026-11-01", ate: "2026-11-30" });
    assert.deepEqual(estado.filtro, { colaboradorId: 3, de: "2026-11-01", ate: "2026-11-30" });
  });

  it("exige colaborador e período, em ordem e de até 366 dias", async () => {
    const { service } = montar();
    const ruins = [
      {},
      { de: "2026-11-01", ate: "2026-11-30" },
      { colaboradorId: "3", ate: "2026-11-30" },
      { colaboradorId: "3", de: "2026-11-30", ate: "2026-11-01" },
      { colaboradorId: "3", de: "2025-01-01", ate: "2026-11-30" },
      { colaboradorId: "abc", de: "2026-11-01", ate: "2026-11-30" },
      { colaboradorId: "3", de: "01/11/2026", ate: "2026-11-30" }, // formato errado não pode virar 500
      { colaboradorId: "3", de: "2026-11-01", ate: "30/11/2026" },
    ];
    for (const ruim of ruins) await rejeita(service.listar(ruim), 400, "VALIDACAO_INVALIDA");
    await service.listar({ colaboradorId: "3", de: "2026-01-01", ate: "2027-01-02" }); // 366 dias: pode
  });
});
