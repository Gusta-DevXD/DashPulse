import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AppError } from "../../src/shared/errors/app-error.js";
import type { Horario, IHorarioRepository } from "../../src/modules/horario/interfaces/horario.interfaces.js";
import { HorarioService } from "../../src/modules/horario/services/horario.service.js";

// Seg a qui 8h30, sex 8h, sáb 2h, domingo folga
const DADOS = { nome: "Horário 4", domingo: 0, segunda: 510, terca: 510, quarta: 510, quinta: 510, sexta: 480, sabado: 120 };
const HORARIO: Horario = { id: 1, emUso: 0, ...DADOS };

// Repository falso: o horário existe, e "trocas" muda o comportamento de um método
function montar(trocas: Partial<IHorarioRepository> = {}) {
  const estado = { gravou: false };
  const repository: IHorarioRepository = {
    async listar() { return [HORARIO]; },
    async buscarPorId() { return HORARIO; },
    async criar() { estado.gravou = true; return HORARIO; },
    async editar() { estado.gravou = true; return HORARIO; },
    async excluir() { return true; },
    async vincular() { estado.gravou = true; return true; },
    ...trocas,
  };
  return { service: new HorarioService(repository), estado };
}

// Erro como o pg entrega
const erroDoBanco = (code: string) => Object.assign(new Error("erro do banco"), { code });

const rejeita = (promessa: Promise<unknown>, status: number, codigo: string) =>
  assert.rejects(promessa, (e: unknown) => e instanceof AppError && e.status === status && e.codigo === codigo);

describe("HorarioService: dados", () => {
  it("grava um horário válido e tira os espaços das pontas do nome", async () => {
    let nome = "";
    const { service } = montar({ async criar(d) { nome = d.nome; return HORARIO; } });
    await service.criar({ ...DADOS, nome: "  Horário 4  " }, 1);
    assert.equal(nome, "Horário 4");
  });

  it("recusa dados inválidos sem chegar ao banco", async () => {
    const { service, estado } = montar();
    const ruins = [
      undefined,
      {},
      { ...DADOS, nome: "   " },
      { ...DADOS, nome: "a".repeat(101) },
      { ...DADOS, segunda: -1 },
      { ...DADOS, segunda: 1441 },
      { ...DADOS, segunda: 510.5 },
      { ...DADOS, segunda: "510" },
      { ...DADOS, sabado: undefined },
      { ...DADOS, domingo: 0, segunda: 0, terca: 0, quarta: 0, quinta: 0, sexta: 0, sabado: 0 }, // nenhum dia de trabalho
    ];
    for (const ruim of ruins) await rejeita(service.criar(ruim, 1), 400, "VALIDACAO_INVALIDA");
    assert.equal(estado.gravou, false);
  });

  it("aceita 24 horas num dia e uma semana de um dia só", async () => {
    const { service } = montar();
    await service.criar({ ...DADOS, segunda: 1440 }, 1);
    await service.criar({ ...DADOS, domingo: 0, segunda: 0, terca: 0, quarta: 0, quinta: 0, sexta: 0, sabado: 60 }, 1);
  });
});

describe("HorarioService: erros do banco e inexistentes", () => {
  it("nome repetido vira 409, na criação e na edição", async () => {
    const { service } = montar({ async criar() { throw erroDoBanco("23505"); }, async editar() { throw erroDoBanco("23505"); } });
    await rejeita(service.criar(DADOS, 1), 409, "HORARIO_REPETIDO");
    await rejeita(service.editar(1, DADOS, 1), 409, "HORARIO_REPETIDO");
  });

  it("horário em uso não é excluído: 409", async () => {
    const { service } = montar({ async excluir() { throw erroDoBanco("23503"); } });
    await rejeita(service.excluir(1, 1), 409, "HORARIO_EM_USO");
  });

  it("outro erro do banco segue como está (vira 500 no errorHandler)", async () => {
    const { service } = montar({ async criar() { throw new Error("caiu"); } });
    await assert.rejects(service.criar(DADOS, 1), (e: unknown) => !(e instanceof AppError));
  });

  it("horário que não existe dá 404 ao buscar, editar e excluir", async () => {
    const { service } = montar({ async buscarPorId() { return null; }, async editar() { return null; }, async excluir() { return false; } });
    await rejeita(service.buscarPorId(1), 404, "HORARIO_NAO_ENCONTRADO");
    await rejeita(service.editar(1, DADOS, 1), 404, "HORARIO_NAO_ENCONTRADO");
    await rejeita(service.excluir(1, 1), 404, "HORARIO_NAO_ENCONTRADO");
  });

  it("id inválido dá 400", async () => {
    const { service } = montar();
    for (const id of ["abc", "0", "-1", "1.5"]) await rejeita(service.buscarPorId(id), 400, "VALIDACAO_INVALIDA");
  });
});

describe("HorarioService: vínculo com o colaborador", () => {
  it("liga e desliga o horário", async () => {
    const chamadas: Array<[number, number | null]> = [];
    const { service } = montar({ async vincular(c, h) { chamadas.push([c, h]); return true; } });
    await service.vincular("3", { horarioId: 7 }, 1);
    await service.vincular("3", { horarioId: null }, 1);
    assert.deepEqual(chamadas, [[3, 7], [3, null]]);
  });

  it("recusa corpo inválido sem chegar ao banco", async () => {
    const { service, estado } = montar();
    for (const ruim of [undefined, {}, { horarioId: "7" }, { horarioId: 0 }, { horarioId: 1.5 }, { horarioId: -2 }]) {
      await rejeita(service.vincular(3, ruim, 1), 400, "VALIDACAO_INVALIDA");
    }
    await rejeita(service.vincular("abc", { horarioId: 1 }, 1), 400, "VALIDACAO_INVALIDA");
    assert.equal(estado.gravou, false);
  });

  it("colaborador inexistente dá 404; horário inexistente dá 400", async () => {
    await rejeita(montar({ async vincular() { return false; } }).service.vincular(3, { horarioId: 1 }, 1), 404, "COLABORADOR_NAO_ENCONTRADO");
    await rejeita(montar({ async vincular() { throw erroDoBanco("23503"); } }).service.vincular(3, { horarioId: 9 }, 1), 400, "HORARIO_INVALIDO");
  });
});
