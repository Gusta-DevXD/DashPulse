import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Cargo, ICargoRepository } from "../../src/modules/cargo/interfaces/cargo.interfaces.js";
import { CargoService } from "../../src/modules/cargo/services/cargo.service.js";

const DADOS = { nome: "Analista", salarioReferencia: 3500, cargaHorariaSemanal: 40 };
const CARGO: Cargo = { id: 1, nome: "Analista", descricao: null, salarioReferencia: "3500.00", cargaHorariaSemanal: 40 };

// Erro como o pg lança, com o código do Postgres
const erroDoBanco = (code: string) => Object.assign(new Error("banco"), { code });

// Repository falso: o cargo existe e tudo dá certo, salvo o que o teste trocar
function montar(trocas: Partial<ICargoRepository> = {}) {
  const repository: ICargoRepository = {
    async listar() { return [CARGO]; },
    async buscarPorId() { return CARGO; },
    async criar() { return CARGO; },
    async editar() { return CARGO; },
    async excluir() { return true; },
    async historico() { return []; },
    ...trocas,
  };
  return new CargoService(repository);
}

describe("CargoService", () => {
  it("mostra o salário de referência a ADMIN, RH e FINANCEIRO", async () => {
    for (const perfil of ["ADMIN", "RH", "FINANCEIRO"] as const) {
      assert.equal((await montar().buscarPorId("1", perfil)).salarioReferencia, "3500.00");
    }
  });

  it("esconde o salário de referência do GESTOR, na lista e no detalhe", async () => {
    const [daLista] = await montar().listar("GESTOR");
    assert.equal("salarioReferencia" in daLista!, false);
    assert.equal("salarioReferencia" in (await montar().buscarPorId("1", "GESTOR")), false);
  });

  it("recusa id inválido sem ir ao banco", async () => {
    const service = montar({ buscarPorId: () => assert.fail("não deveria consultar") });
    for (const id of ["abc", "0", "-1", "1.5", "2147483648"]) {
      await assert.rejects(service.buscarPorId(id, "ADMIN"), { status: 400, codigo: "VALIDACAO_INVALIDA" });
    }
  });

  it("responde 404 quando o cargo não existe", async () => {
    const service = montar({
      async buscarPorId() { return null; },
      async editar() { return null; },
      async excluir() { return false; },
    });
    const esperado = { status: 404, codigo: "CARGO_NAO_ENCONTRADO" };

    await assert.rejects(service.buscarPorId("9", "ADMIN"), esperado);
    await assert.rejects(service.editar("9", DADOS, 1), esperado);
    await assert.rejects(service.excluir("9", 1), esperado);
  });

  it("traduz nome repetido em 409, ao criar e ao editar", async () => {
    const repetido = async () => { throw erroDoBanco("23505"); };
    const service = montar({ criar: repetido, editar: repetido });
    const esperado = { status: 409, codigo: "NOME_REPETIDO" };

    await assert.rejects(service.criar(DADOS, 1), esperado);
    await assert.rejects(service.editar("1", DADOS, 1), esperado);
  });

  it("traduz cargo em uso em 409", async () => {
    const service = montar({ async excluir() { throw erroDoBanco("23503"); } });
    await assert.rejects(service.excluir("1", 1), { status: 409, codigo: "CARGO_EM_USO" });
  });

  it("deixa passar um erro desconhecido do banco", async () => {
    const service = montar({ async excluir() { throw erroDoBanco("08006"); } });
    await assert.rejects(service.excluir("1", 1), { code: "08006" });
  });

  it("limita a 30 horas o cargo com estagiário ativo", async () => {
    // O repository falso chama a regra como o de verdade faz na transação
    const comEstagiario = montar({
      async editar(_id, _dados, _usuario, validar) { validar(true); return CARGO; },
    });
    await comEstagiario.editar("1", { ...DADOS, cargaHorariaSemanal: 30 }, 1);
    await assert.rejects(
      comEstagiario.editar("1", { ...DADOS, cargaHorariaSemanal: 31 }, 1),
      { status: 409, codigo: "CARGA_DE_ESTAGIO" },
    );

    const semEstagiario = montar({
      async editar(_id, _dados, _usuario, validar) { validar(false); return CARGO; },
    });
    await semEstagiario.editar("1", { ...DADOS, cargaHorariaSemanal: 44 }, 1);
  });
});
