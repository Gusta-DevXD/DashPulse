import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { avaliarPedido, type PedidoDeFerias } from "../../src/shared/regras/solicitacoes.js";

const HOJE = "2026-06-01";
// Admitida em 10/01/2025: o primeiro período se completa em 09/01/2026 e vale até 09/01/2027
const pedido = (troca: Partial<PedidoDeFerias> = {}): PedidoDeFerias => ({
  inicio: "2026-08-03", fim: "2026-08-17", // 15 dias
  admissao: "2025-01-10", tipoContrato: "CLT", ferias: [], faltas: [], ...troca,
});

describe("avaliação do pedido de férias", () => {
  it("dentro do saldo e com antecedência: sem avisos", () => {
    assert.deepEqual(avaliarPedido(pedido(), HOJE), { saldo: 30, avisos: [] });
  });

  it("avisa quando passa do saldo, já descontadas as férias lançadas e as faltas", () => {
    const ferias = [{ inicio: "2026-03-02", fim: "2026-03-21" }]; // 20 dias
    assert.deepEqual(avaliarPedido(pedido({ ferias }), HOJE), {
      saldo: 10, avisos: ["Passa do saldo: pede 15 dias e tem 10."],
    });

    // 6 faltas injustificadas: o direito cai de 30 para 24 (art. 130)
    const faltas = ["01", "02", "03", "04", "05", "08"].map((dia) => `2025-09-${dia}`);
    assert.equal(avaliarPedido(pedido({ ferias, faltas }), HOJE).saldo, 4);
  });

  it("conta o período que se completa até o início das férias, e não o que ainda vai se completar", () => {
    const admissao = "2025-07-10"; // hoje ainda não tem um ano de casa
    assert.equal(avaliarPedido(pedido({ admissao }), HOJE).saldo, 30);
    assert.equal(avaliarPedido(pedido({ admissao, inicio: "2026-07-06", fim: "2026-07-20" }), HOJE).saldo, 0);
  });

  it("período com o prazo vencido não entra no saldo", () => {
    assert.equal(avaliarPedido(pedido({ admissao: "2023-01-10" }), HOJE).saldo, 30);
  });

  it("avisa quando faltam menos de 30 dias para o início", () => {
    const aviso = "Faltam menos de 30 dias para o início (art. 135 da CLT).";
    assert.deepEqual(avaliarPedido(pedido({ inicio: "2026-06-30", fim: "2026-07-10" }), HOJE).avisos, [aviso]);
    assert.deepEqual(avaliarPedido(pedido({ inicio: "2026-07-01", fim: "2026-07-10" }), HOJE).avisos, []);
  });

  it("avisa quando o início já passou sem resposta", () => {
    assert.deepEqual(avaliarPedido(pedido({ inicio: "2026-05-20", fim: "2026-06-05" }), HOJE).avisos, ["O início já passou."]);
  });

  it("estágio não tem saldo nem antecedência da CLT", () => {
    const estagio = pedido({ tipoContrato: "ESTAGIO", inicio: "2026-06-02", fim: "2026-06-03" });
    assert.deepEqual(avaliarPedido(estagio, HOJE), { saldo: null, avisos: [] });
  });
});
