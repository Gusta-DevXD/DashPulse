import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Colaborador, IColaboradorRepository } from "../../src/modules/colaborador/interfaces/colaborador.interfaces.js";
import { ColaboradorService } from "../../src/modules/colaborador/services/colaborador.service.js";

const DADOS = {
  nome: "Bia", cpf: "529.982.247-25", dataAdmissao: "2025-01-10",
  tipoContrato: "CLT", salario: 2000, cargoId: 1,
};
const BIA: Colaborador = {
  id: 1, nome: "Bia", cpf: "52998224725", email: "bia@empresa.com", telefone: "11 99999-0000",
  dataAdmissao: "2025-01-10", tipoContrato: "CLT", salario: "2000.00", dataFim: null, ativo: true, cargoId: 1,
};
const RESTRITOS = ["salario", "cpf", "email", "telefone"];

// Repository falso. "carga" e "situacao" são o que o de verdade leria na transação
function montar(
  { carga = 40 as number | null, situacao = { tipoContrato: "CLT" as Colaborador["tipoContrato"], ativo: true } } = {},
  trocas: Partial<IColaboradorRepository> = {},
) {
  const repository: IColaboradorRepository = {
    async listar() { return { itens: [BIA], total: 1 }; },
    async buscarPorId() { return BIA; },
    async criar(_dados, _usuario, validar) { validar(carga, situacao); return BIA; },
    async importar(lista, _usuario, avaliar) {
      return avaliar(new Map(carga === null ? [] : [[1, carga]]), new Set()) ? lista.length : 0;
    },
    async editar(_id, _dados, _usuario, validar) { validar(carga, situacao); return BIA; },
    async alterarSalario() { return BIA; },
    async alterarStatus(_id, _ativo, _usuario, validar) { validar(carga, situacao); return BIA; },
    ...trocas,
  };
  return new ColaboradorService(repository);
}

const ESTAGIARIO = { tipoContrato: "ESTAGIO" as const, ativo: true };

describe("ColaboradorService", () => {
  it("mostra tudo a ADMIN, RH e FINANCEIRO", async () => {
    for (const perfil of ["ADMIN", "RH", "FINANCEIRO"] as const) {
      assert.deepEqual(await montar().buscarPorId("1", perfil), BIA);
    }
  });

  it("esconde CPF, contatos e salário do GESTOR", async () => {
    const detalhe = await montar().buscarPorId("1", "GESTOR");
    const lista = await montar().listar({}, "GESTOR");

    for (const item of [detalhe, lista.itens[0]!]) {
      for (const campo of RESTRITOS) assert.equal(campo in item, false, campo);
      assert.equal(item.nome, "Bia");
    }
  });

  it("pagina com os padrões 1 e 50", async () => {
    const lista = await montar().listar({}, "ADMIN");
    assert.deepEqual({ pagina: lista.pagina, porPagina: lista.porPagina, total: lista.total }, { pagina: 1, porPagina: 50, total: 1 });
  });

  it("responde 404 quando o colaborador não existe", async () => {
    const nada = async () => null;
    const service = montar({}, { buscarPorId: nada, editar: nada, alterarStatus: nada });
    const esperado = { status: 404, codigo: "COLABORADOR_NAO_ENCONTRADO" };

    await assert.rejects(service.buscarPorId("9", "ADMIN"), esperado);
    await assert.rejects(service.editar("9", DADOS, 1), esperado);
    await assert.rejects(service.alterarStatus("9", { ativo: false }, 1), esperado);
  });

  it("traduz CPF repetido em 409", async () => {
    const repetido = async () => { throw Object.assign(new Error("banco"), { code: "23505" }); };
    const service = montar({}, { criar: repetido, editar: repetido });
    const esperado = { status: 409, codigo: "CPF_REPETIDO" };

    await assert.rejects(service.criar(DADOS, 1), esperado);
    await assert.rejects(service.editar("1", DADOS, 1), esperado);
  });

  it("recusa cargo que não existe", async () => {
    await assert.rejects(montar({ carga: null }).criar(DADOS, 1), { status: 400, codigo: "CARGO_INVALIDO" });
  });

  it("não deixa bloquear o próprio login, nem o de um administrador sem ser um", async () => {
    const desativar = (proprio: boolean, perfil: "ADMIN" | "FUNCIONARIO", autorEhAdmin: boolean) =>
      montar({}, {
        async alterarStatus(_id, _ativo, _usuario, _validar, conferir) { conferir({ proprio, perfil, autorEhAdmin }); return BIA; },
      }).alterarStatus("1", { ativo: false }, 1);

    await assert.rejects(desativar(true, "ADMIN", true), { status: 409, codigo: "PROPRIO_CADASTRO" });
    await assert.rejects(desativar(false, "ADMIN", false), { status: 403, codigo: "ACESSO_NEGADO" });
    await desativar(false, "ADMIN", true);
    await desativar(false, "FUNCIONARIO", false);
  });

  it("limita a 30 horas o estagiário ativo", async () => {
    const esperado = { status: 409, codigo: "CARGA_DE_ESTAGIO" };

    await montar({ carga: 30, situacao: ESTAGIARIO }).criar(DADOS, 1);
    await assert.rejects(montar({ carga: 31, situacao: ESTAGIARIO }).criar(DADOS, 1), esperado);
    await assert.rejects(montar({ carga: 31, situacao: ESTAGIARIO }).alterarStatus("1", { ativo: true }, 1), esperado);
    await montar({ carga: 31, situacao: { ...ESTAGIARIO, ativo: false } }).editar("1", DADOS, 1);
    await montar({ carga: 44 }).criar(DADOS, 1); // CLT não tem esse limite
  });

  it("junta os erros de toda a lista na importação", async () => {
    const colaboradores = [
      DADOS,
      { ...DADOS, nome: "", salario: 0 },
      { ...DADOS, cargoId: 2 }, // CPF igual ao do primeiro e cargo inexistente
      { ...DADOS, cpf: "11144477735", tipoContrato: "ESTAGIO", dataFim: "2026-01-10" },
    ];
    const r = await montar().importar({ confirmar: true, colaboradores }, 1);

    assert.equal(r.importados, 0);
    assert.deepEqual(r.erros, [
      { indice: 1, mensagem: "Informe o nome do colaborador." },
      { indice: 1, mensagem: "O salário deve ser maior que zero." },
      { indice: 2, mensagem: "Este CPF aparece mais de uma vez na lista." },
      { indice: 2, mensagem: "Cargo não encontrado." },
      { indice: 3, mensagem: "Estagiário não pode ocupar cargo com mais de 30 horas semanais." },
    ]);
  });

  it("só importa com confirmar, e de 1 a 200 pessoas", async () => {
    const service = montar();
    assert.deepEqual(await service.importar({ confirmar: false, colaboradores: [DADOS] }, 1), { importados: 0, erros: [] });
    assert.deepEqual(await service.importar({ confirmar: true, colaboradores: [DADOS] }, 1), { importados: 1, erros: [] });

    for (const corpo of [undefined, { colaboradores: [DADOS] }, { confirmar: true, colaboradores: [] }, { confirmar: true, colaboradores: Array(201).fill(DADOS) }]) {
      await assert.rejects(service.importar(corpo, 1), { status: 400 });
    }
  });

  it("traduz o CPF cadastrado por outra pessoa durante a importação", async () => {
    const service = montar({}, { importar: async () => { throw Object.assign(new Error("banco"), { code: "23505" }); } });
    await assert.rejects(service.importar({ confirmar: true, colaboradores: [DADOS] }, 1), { status: 409, codigo: "CPF_REPETIDO" });
  });

  it("exige ativo booleano no status", async () => {
    await assert.rejects(montar().alterarStatus("1", { ativo: "false" }, 1), { status: 400 });
  });
});
