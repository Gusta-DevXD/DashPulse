import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { hojeNoBrasil, limitesDoMes, somarDias } from "../../src/shared/regras/datas.js";
import { auditoriaDe, criar, dadosCargo, dadosColaborador, limparBanco, logar, mudarStatus, PERFIS, subirApi, type Api } from "./ajuda.js";

// As datas seguem o dia em que o teste roda. O horário tem carga todo dia, para a conta não depender do calendário
const HOJE = hojeNoBrasil();
const ONTEM = somarDias(HOJE, -1);
const MES = HOJE.slice(0, 7);
const SEGUINTE = somarDias(limitesDoMes(MES).ate, 1).slice(0, 7);
const DEPOIS = somarDias(limitesDoMes(SEGUINTE).ate, 1).slice(0, 7);
const ANTERIOR = somarDias(`${MES}-01`, -1).slice(0, 7);
const DIAS = Number(limitesDoMes(MES).ate.slice(8));

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let colaboradorId: number;
let tipoId: number;
let valeId: number; // R$ 11,00 por dia, desde sempre
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  const cargo = await criar(api, admin.token, "/api/cargos", dadosCargo());
  colaboradorId = (await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargo.id, { dataAdmissao: "2020-01-01" }))).id;
  await pool.query(
    `WITH h AS (INSERT INTO "Horario" (nome, domingo, segunda, terca, quarta, quinta, sexta, sabado)
       VALUES ('Todo dia', 60, 60, 60, 60, 60, 60, 60) RETURNING id)
     UPDATE "Colaborador" SET "horarioId" = (SELECT id FROM h)`);
  tipoId = (await criar(api, admin.token, "/api/tipos-vale", { nome: "Transporte", base: "DIARIO", valorPadrao: 11, descontaFaltas: true, ativo: true })).id;
  valeId = (await criar(api, admin.token, "/api/vales", { colaboradorId, tipoId, valor: 11, inicio: "2020-01-01", fim: null })).id;
});
afterEach(() => api.fechar());
after(() => pool.end());

const ROTA = "/api/fechamentos-vale";
const pedir = (caminho = "", opcoes: Parameters<Api["pedir"]>[1] = {}) => api.pedir(`${ROTA}${caminho}`, { token: admin.token, ...opcoes });
const previa = async (mes = MES) => (await pedir(`?mes=${mes}`)).corpo.data;
const fechar = (itens: unknown, mes = MES) => pedir("", { metodo: "POST", corpo: { mes, itens } });
const fecharOk = async (mes = MES) => {
  const { itens } = await previa(mes);
  const r = await fechar(itens.map((i: { valeId: number; total: string }) => ({ valeId: i.valeId, total: Number(i.total) })), mes);
  assert.equal(r.status, 201, r.corpo?.error);
  return r.corpo.data;
};
const faltar = (data: string) => criar(api, admin.token, "/api/faltas", { colaboradorId, data, justificada: true, motivo: "Consulta" });
const semHorario = () => pool.query(`UPDATE "Colaborador" SET "horarioId" = NULL`);

describe("fechamento de vales: acesso", () => {
  it("RH só vê; ADMIN e FINANCEIRO fecham; GESTOR e FUNCIONARIO ficam de fora", async () => {
    const ver = [["GET", ""], ["GET", `/historico?colaboradorId=${colaboradorId}`]] as const;
    const alterar = [["POST", "", 400], ["DELETE", "/9999", 404], ["PATCH", "/9999/pagamento", 400]] as const;
    for (const [metodo, caminho] of [...ver, ...alterar]) assert.equal((await api.pedir(ROTA + caminho, { metodo })).status, 401);

    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const ve = ["ADMIN", "RH", "FINANCEIRO"].includes(perfil);
      const fecha = ["ADMIN", "FINANCEIRO"].includes(perfil);
      for (const [metodo, caminho] of ver) assert.equal((await pedir(caminho, { metodo, token })).status, ve ? 200 : 403, `${perfil} ${metodo} ${caminho}`);
      for (const [metodo, caminho, status] of alterar) {
        assert.equal((await pedir(caminho, { metodo, token })).status, fecha ? status : 403, `${perfil} ${metodo} ${caminho}`);
      }
    }
  });
});

describe("prévia", () => {
  it("calcula os dias e as faltas, sem mostrar o motivo", async () => {
    await faltar(ONTEM);
    const r = await pedir(`?mes=${MES}`);
    const { itens, ...mes } = r.corpo.data;
    assert.deepEqual(mes, {
      id: null, mes: MES, faltasDe: `${ANTERIOR}-01`, faltasAte: ONTEM,
      fechadoEm: null, fechadoPor: null, podeReabrir: false, impedimento: null,
    });
    assert.deepEqual(itens, [{
      id: null, valeId, colaboradorId, nome: "Ana Souza", cpf: "52998224725", tipoNome: "Transporte", base: "DIARIO",
      valor: "11.00", dias: DIAS, faltas: 1, ajuste: "0.00", ajusteMotivo: null, total: ((DIAS - 1) * 11).toFixed(2), pagoEm: null,
    }]);
    assert.ok(!JSON.stringify(r.corpo).includes("Consulta"));
  });

  it("sem horário não há dias nem total; inativo não aparece; mês inválido é recusado", async () => {
    await semHorario();
    const [item] = (await previa()).itens;
    assert.deepEqual([item.dias, item.total], [null, null]);
    await mudarStatus(api, admin.token, colaboradorId, false);
    assert.deepEqual((await previa()).itens, []);
    assert.equal((await pedir("?mes=2026-13")).status, 400);
  });
});

describe("fechar", () => {
  it("grava as cópias: mudar o tipo depois não muda o mês", async () => {
    const ajustado = DIAS * 11 - 5.5;
    const r = await fechar([{ valeId, ajuste: -5.5, ajusteMotivo: " Pago a mais ", total: ajustado }]);
    assert.equal(r.status, 201, r.corpo.error);
    await api.pedir(`/api/tipos-vale/${tipoId}`, {
      metodo: "PUT", token: admin.token, corpo: { nome: "VT", base: "DIARIO", valorPadrao: 20, descontaFaltas: false, ativo: true },
    });

    const fechado = await previa();
    const [item] = fechado.itens;
    assert.deepEqual(fechado, r.corpo.data);
    assert.deepEqual([fechado.fechadoPor, fechado.podeReabrir, fechado.impedimento], [admin.email, true, null]);
    assert.deepEqual(
      [item.tipoNome, item.valor, item.dias, item.ajuste, item.ajusteMotivo, item.total],
      ["Transporte", "11.00", DIAS, "-5.50", "Pago a mais", ajustado.toFixed(2)],
    );
    const { corpo } = await pedir(`/historico?colaboradorId=${colaboradorId}`);
    assert.deepEqual([corpo.data.length, corpo.data[0].mes, corpo.data[0].total], [1, MES, ajustado.toFixed(2)]);
    assert.deepEqual((await auditoriaDe("FechamentoVale")).map((a) => [a.acao, a.detalhes.mes]), [["CRIAR", MES]]);
  });

  it("recusa quando os valores mudaram ou os itens não batem, sem gravar nada", async () => {
    const total = DIAS * 11;
    await faltar(ONTEM); // lançada depois de a tela abrir
    assert.equal((await fechar([{ valeId, total }])).status, 409);
    assert.equal((await fechar([])).status, 409);
    assert.equal((await fechar([{ valeId: 9999, total: total - 11 }])).status, 409);
    assert.equal((await fechar([{ valeId, dias: 1, total: total - 11 }])).status, 409); // com horário, os dias não são digitados
    assert.equal((await previa()).id, null);
    assert.equal((await fechar([{ valeId, total: total - 11 }])).status, 201);
  });

  it("recusa ajuste sem motivo, item repetido e casas decimais demais", async () => {
    const total = DIAS * 11 + 1;
    for (const itens of [
      [{ valeId, ajuste: 1, total }], [{ valeId, ajuste: 1, ajusteMotivo: "  ", total }],
      [{ valeId, ajuste: 1.005, ajusteMotivo: "x", total }], [{ valeId, total }, { valeId, total }], [{ valeId }],
    ]) assert.equal((await fechar(itens)).status, 400, JSON.stringify(itens));
    assert.equal((await pedir("", { metodo: "POST", corpo: { itens: [] } })).status, 400); // sem o mês
  });

  it("quem fecha não lança ajuste nem dias no próprio vale, mas fecha o valor calculado", async () => {
    await pool.query(`UPDATE "Colaborador" SET "usuarioId" = $1 WHERE id = $2`, [admin.id, colaboradorId]);
    const recusa = "Você não pode lançar dias nem ajuste no seu próprio vale: outra pessoa autorizada precisa fechar o mês.";
    const ajustado = await fechar([{ valeId, ajuste: 50, ajusteMotivo: "Extra", total: DIAS * 11 + 50 }]);
    assert.deepEqual([ajustado.status, ajustado.corpo.error], [409, recusa]);

    await semHorario();
    const digitado = await fechar([{ valeId, dias: 10, total: 110 }]);
    assert.deepEqual([digitado.status, digitado.corpo.error], [409, recusa]);

    await pool.query(`UPDATE "Colaborador" SET "horarioId" = (SELECT id FROM "Horario")`);
    await fecharOk();
  });

  it("sem horário, exige os dias digitados, até o tamanho do mês", async () => {
    await semHorario();
    assert.equal((await fechar([{ valeId, total: 0 }])).status, 400);
    assert.equal((await fechar([{ valeId, dias: 32, total: 352 }])).status, 400);
    const r = await fechar([{ valeId, dias: 10, total: 110 }]);
    assert.deepEqual([r.status, r.corpo.data.itens[0].dias, r.corpo.data.itens[0].total], [201, 10, "110.00"]);
  });

  it("só até o mês que vem e nunca antes do último fechado", async () => {
    assert.ok((await previa(DEPOIS)).impedimento);
    assert.equal((await fechar([{ valeId, total: 0 }], DEPOIS)).status, 409);
    await fecharOk(SEGUINTE);
    const antigo = await previa(MES);
    assert.ok(antigo.impedimento);
    assert.deepEqual(antigo.itens, []);
    assert.equal((await fechar([{ valeId, total: DIAS * 11 }])).status, 409);
  });

  it("a falta descontada num mês não desconta de novo no seguinte", async () => {
    await faltar(ONTEM);
    assert.equal((await fecharOk()).itens[0].faltas, 1);
    const seguinte = await previa(SEGUINTE);
    assert.deepEqual([seguinte.faltasDe, seguinte.itens[0].faltas], [HOJE, 0]);
  });

  it("ao mesmo tempo, só um fecha", async () => {
    const itens = [{ valeId, total: DIAS * 11 }];
    const r = await Promise.all([1, 2, 3].map(() => fechar(itens)));
    assert.deepEqual(r.map((x) => x.status).sort(), [201, 409, 409]);
  });

  it("editar o vale ao mesmo tempo nunca deixa o mês com um valor diferente do vale", async () => {
    const [fechou, editou] = await Promise.all([
      fechar([{ valeId, total: DIAS * 11 }]),
      api.pedir(`/api/vales/${valeId}`, { metodo: "PUT", token: admin.token, corpo: { valor: 12, inicio: "2020-01-01", fim: null } }),
    ]);
    assert.deepEqual([fechou.status, editou.status].sort(), fechou.status === 201 ? [201, 409] : [200, 409]);
  });
});

describe("pagamento e reabertura", () => {
  it("marca e desmarca; com item pago não reabre", async () => {
    const { id, itens } = await fecharOk();
    const pagar = (corpo: object) => pedir(`/${id}/pagamento`, { metodo: "PATCH", corpo });
    const item = itens[0].id;

    const pago = await pagar({ itens: [item], pagoEm: HOJE });
    assert.deepEqual([pago.status, pago.corpo.data.itens[0].pagoEm, pago.corpo.data.podeReabrir], [200, HOJE, false]);
    assert.equal((await pedir(`/${id}`, { metodo: "DELETE" })).status, 409);
    assert.equal((await pagar({ itens: [item], pagoEm: somarDias(HOJE, 1) })).status, 400);
    assert.equal((await pagar({ itens: [item, 9999], pagoEm: HOJE })).status, 400);
    assert.equal((await pagar({ itens: [], pagoEm: HOJE })).status, 400);
    assert.equal((await pagar({ itens: [item] })).status, 400); // desmarcar pede o null escrito

    assert.equal((await pagar({ itens: [item], pagoEm: null })).corpo.data.itens[0].pagoEm, null);
    assert.equal((await pedir(`/${id}`, { metodo: "DELETE" })).status, 200);
    assert.equal((await previa()).id, null);

    const registros = await auditoriaDe("FechamentoVale");
    assert.deepEqual(registros.map((r) => r.acao), ["CRIAR", "EDITAR", "EDITAR", "EXCLUIR"]);
    assert.deepEqual(registros[2].detalhes.anterior.itens, [{ id: item, pagoEm: HOJE }]);
    assert.equal(registros[3].detalhes.anterior.itens[0].total, (DIAS * 11).toFixed(2));
  });

  it("só reabre o último mês", async () => {
    const primeiro = await fecharOk();
    const segundo = await fecharOk(SEGUINTE);
    assert.equal((await previa()).podeReabrir, false);
    assert.equal((await pedir(`/${primeiro.id}`, { metodo: "DELETE" })).status, 409);
    assert.equal((await pedir(`/${segundo.id}`, { metodo: "DELETE" })).status, 200);
    assert.equal((await pedir(`/${primeiro.id}`, { metodo: "DELETE" })).status, 200);
  });
});
