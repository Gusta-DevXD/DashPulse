import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AppError } from "../../src/shared/errors/app-error.js";
import type { Feriado, IFeriadoRepository } from "../../src/modules/feriado/interfaces/feriado.interfaces.js";
import { FeriadoService } from "../../src/modules/feriado/services/feriado.service.js";

const DADOS = { data: "2026-11-02", nome: "Finados" };
const FERIADO: Feriado = { id: 1, ...DADOS };

// Repository falso: o feriado existe, e "trocas" muda o comportamento de um método.
// "gravou" diz se a chamada passou pela validação do service
function montar(trocas: Partial<IFeriadoRepository> = {}) {
  const estado = { gravou: false, ano: undefined as number | undefined };
  const repository: IFeriadoRepository = {
    async listar(ano) { estado.ano = ano; return [FERIADO]; },
    async buscarPorId() { return FERIADO; },
    async criar() { estado.gravou = true; return FERIADO; },
    async editar() { estado.gravou = true; return FERIADO; },
    async excluir() { return true; },
    ...trocas,
  };
  return { service: new FeriadoService(repository), estado };
}

// Erro como o pg entrega quando a data já existe
const dataRepetida = () => Object.assign(new Error("duplicate key"), { code: "23505" });

const rejeita = (promessa: Promise<unknown>, status: number, codigo: string) =>
  assert.rejects(promessa, (e: unknown) => e instanceof AppError && e.status === status && e.codigo === codigo);

describe("FeriadoService", () => {
  it("grava um feriado válido e tira os espaços das pontas do nome", async () => {
    let nome = "";
    const { service, estado } = montar({ async criar(d) { nome = d.nome; return FERIADO; } });
    await service.criar({ ...DADOS, nome: "  Finados  " }, 1);
    assert.equal(nome, "Finados");
    assert.equal(estado.gravou, false); // o criar foi o substituto
  });

  it("recusa dados inválidos sem chegar ao banco", async () => {
    const { service, estado } = montar();
    for (const ruim of [undefined, {}, { ...DADOS, nome: "   " }, { ...DADOS, nome: "a".repeat(101) }, { ...DADOS, data: "02/11/2026" }, { ...DADOS, data: "1800-01-01" }]) {
      await rejeita(service.criar(ruim, 1), 400, "VALIDACAO_INVALIDA");
    }
    assert.equal(estado.gravou, false);
  });

  it("data repetida vira 409, na criação e na edição", async () => {
    const { service } = montar({ async criar() { throw dataRepetida(); }, async editar() { throw dataRepetida(); } });
    await rejeita(service.criar(DADOS, 1), 409, "FERIADO_REPETIDO");
    await rejeita(service.editar(1, DADOS, 1), 409, "FERIADO_REPETIDO");
  });

  it("outro erro do banco segue como está (vira 500 no errorHandler)", async () => {
    const { service } = montar({ async criar() { throw new Error("caiu"); } });
    await assert.rejects(service.criar(DADOS, 1), (e: unknown) => !(e instanceof AppError));
  });

  it("feriado que não existe dá 404 ao buscar, editar e excluir", async () => {
    const { service } = montar({ async buscarPorId() { return null; }, async editar() { return null; }, async excluir() { return false; } });
    await rejeita(service.buscarPorId(1), 404, "FERIADO_NAO_ENCONTRADO");
    await rejeita(service.editar(1, DADOS, 1), 404, "FERIADO_NAO_ENCONTRADO");
    await rejeita(service.excluir(1, 1), 404, "FERIADO_NAO_ENCONTRADO");
  });

  it("id inválido dá 400", async () => {
    const { service } = montar();
    for (const id of ["abc", "0", "-1", "1.5"]) await rejeita(service.buscarPorId(id), 400, "VALIDACAO_INVALIDA");
  });

  it("o ano da lista é validado e repassado", async () => {
    const { service, estado } = montar();
    await service.listar({ ano: "2026" });
    assert.equal(estado.ano, 2026);
    await service.listar({});
    assert.equal(estado.ano, undefined);
    await rejeita(service.listar({ ano: "abc" }), 400, "VALIDACAO_INVALIDA");
  });
});
