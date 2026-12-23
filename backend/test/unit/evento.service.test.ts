import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Evento, IEventoRepository } from "../../src/modules/evento/interfaces/evento.interfaces.js";
import { EventoService } from "../../src/modules/evento/services/evento.service.js";
import { hojeNoBrasil, limitesDoMes } from "../../src/shared/regras/datas.js";

const DADOS = { titulo: "Planejamento", data: "2026-12-15", horaInicio: "09:00", horaFim: "10:30", participantes: [2] };
// Reunião criada pelo usuário 10 (um RH)
const EVENTO: Evento = {
  id: 1, titulo: "Planejamento", data: "2026-12-15", horaInicio: "09:00", horaFim: "10:30", local: null, descricao: null,
  criadoPor: { id: 10, nome: "rh@empresa.com" }, participantes: [{ id: 2, nome: "Ana Souza" }],
};

// Repository falso: o banco "encontra" os convidados inválidos passados e a reunião do usuário 10.
// "gravou" diz se a gravação passou pelas regras do service
function montar(invalidos: number[] = [], trocas: Partial<IEventoRepository> = {}) {
  const estado = { gravou: false, periodo: null as [string, string] | null };
  const repository: IEventoRepository = {
    async listar(de, ate) {
      estado.periodo = [de, ate];
      return [EVENTO];
    },
    async listarConvidaveis() { return []; },
    async buscarPorId() { return EVENTO; },
    async criar(_dados, _usuarioId, validarConvidados) {
      validarConvidados(invalidos);
      estado.gravou = true;
      return EVENTO;
    },
    async editar(_id, _dados, _usuarioId, validarDono, validarConvidados) {
      validarDono(EVENTO.criadoPor.id);
      validarConvidados(invalidos);
      estado.gravou = true;
      return EVENTO;
    },
    async excluir(_id, _usuarioId, validarDono) {
      validarDono(EVENTO.criadoPor.id);
      estado.gravou = true;
      return true;
    },
    ...trocas,
  };
  return { service: new EventoService(repository), estado };
}

describe("limitesDoMes", () => {
  it("devolve o primeiro e o último dia, inclusive em fevereiro bissexto", () => {
    assert.deepEqual(limitesDoMes("2028-02"), { de: "2028-02-01", ate: "2028-02-29" });
    assert.deepEqual(limitesDoMes("2026-02"), { de: "2026-02-01", ate: "2026-02-28" });
    assert.deepEqual(limitesDoMes("2026-12"), { de: "2026-12-01", ate: "2026-12-31" });
  });
});

describe("EventoService", () => {
  it("lista o mês pedido ou, sem ele, o mês atual", async () => {
    const { service, estado } = montar();
    await service.listar({ mes: "2026-12" });
    assert.deepEqual(estado.periodo, ["2026-12-01", "2026-12-31"]);

    await service.listar({});
    const atual = limitesDoMes(hojeNoBrasil().slice(0, 7));
    assert.deepEqual(estado.periodo, [atual.de, atual.ate]);
  });

  it("recusa mês inválido sem ir ao banco", async () => {
    const { service } = montar([], { listar: () => assert.fail("não deveria consultar") });
    for (const mes of ["2026-13", "26-12", "2026-1", ["2026-12", "2027-01"]]) {
      await assert.rejects(service.listar({ mes }), { status: 400, codigo: "VALIDACAO_INVALIDA" });
    }
  });

  it("recusa dados inválidos sem gravar", async () => {
    const { service, estado } = montar();
    const casos = [
      [{ horaFim: "09:00" }, "A hora de fim deve ser depois da hora de início."],
      [{ horaFim: "08:00" }, "A hora de fim deve ser depois da hora de início."],
      [{ participantes: [] }, "Convide pelo menos uma pessoa."],
      [{ participantes: [2, 2] }, "Há convidado repetido."],
      [{ titulo: "   " }, "Informe o título da reunião."],
      [{ horaInicio: "24:00" }, "Informe a hora de início no formato HH:MM, de 00:00 a 23:59."],
      [{ participantes: ["2"] }, "Convidado inválido."],
    ] as const;

    for (const [troca, mensagem] of casos) {
      await assert.rejects(service.criar({ ...DADOS, ...troca }, { id: 1, perfil: "ADMIN" }), {
        status: 400, codigo: "VALIDACAO_INVALIDA", message: mensagem,
      });
    }
    assert.equal(estado.gravou, false);
  });

  it("guarda local e descrição vazios como null", async () => {
    let gravado: unknown;
    const { service } = montar([], {
      async criar(dados) {
        gravado = dados;
        return EVENTO;
      },
    });
    await service.criar({ ...DADOS, local: "  ", descricao: "" }, { id: 1, perfil: "ADMIN" });
    assert.deepEqual(gravado, { ...DADOS, local: null, descricao: null });
  });

  it("recusa convidado inativo ou inexistente, sem gravar", async () => {
    const { service, estado } = montar([99]);
    const esperado = { status: 409, codigo: "CONVIDADO_INVALIDO" };
    await assert.rejects(service.criar(DADOS, { id: 1, perfil: "ADMIN" }), esperado);
    await assert.rejects(service.editar("1", DADOS, { id: 1, perfil: "ADMIN" }), esperado);
    assert.equal(estado.gravou, false);
  });

  it("o GESTOR só altera as reuniões que criou; ADMIN e RH alteram qualquer uma", async () => {
    const outro = montar();
    const esperado = { status: 403, codigo: "EVENTO_DE_OUTRO" };
    await assert.rejects(outro.service.editar("1", DADOS, { id: 20, perfil: "GESTOR" }), esperado);
    await assert.rejects(outro.service.excluir("1", { id: 20, perfil: "GESTOR" }), esperado);
    assert.equal(outro.estado.gravou, false);

    // O usuário 10 criou a reunião, mesmo sendo GESTOR aqui
    for (const autor of [{ id: 10, perfil: "GESTOR" }, { id: 30, perfil: "RH" }, { id: 40, perfil: "ADMIN" }] as const) {
      const { service, estado } = montar();
      await service.editar("1", DADOS, autor);
      await service.excluir("1", autor);
      assert.equal(estado.gravou, true, autor.perfil);
    }
  });

  it("responde 404 quando a reunião não existe", async () => {
    const { service } = montar([], {
      async buscarPorId() { return null; },
      async editar() { return null; },
      async excluir() { return false; },
    });
    const esperado = { status: 404, codigo: "EVENTO_NAO_ENCONTRADO" };
    await assert.rejects(service.buscarPorId("1"), esperado);
    await assert.rejects(service.editar("1", DADOS, { id: 1, perfil: "ADMIN" }), esperado);
    await assert.rejects(service.excluir("1", { id: 1, perfil: "ADMIN" }), esperado);
  });
});
