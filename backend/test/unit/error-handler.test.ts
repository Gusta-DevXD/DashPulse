import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Request, Response } from "express";
import { AppError } from "../../src/shared/errors/app-error.js";
import { errorHandler } from "../../src/shared/middlewares/error-handler.js";

// Roda o errorHandler com um res falso e devolve o que o cliente receberia
function responder(erro: unknown) {
  const saida = { status: 0, corpo: undefined as unknown };
  const res = {
    headersSent: false,
    status(codigo: number) { saida.status = codigo; return this; },
    json(corpo: unknown) { saida.corpo = corpo; return this; },
  } as unknown as Response;

  errorHandler(erro, { method: "GET", originalUrl: "/x" } as Request, res, () => {});
  return saida;
}

const erro = (status: number, error: string) => ({ status, corpo: { ok: false, error } });

describe("errorHandler", () => {
  it("devolve o status e a mensagem do AppError", () => {
    assert.deepEqual(responder(new AppError(409, "X", "Já existe.")), erro(409, "Já existe."));
  });

  it("traduz os erros do Express sem repetir o detalhe", () => {
    assert.deepEqual(responder({ type: "entity.parse.failed" }), erro(400, "JSON inválido."));
    assert.deepEqual(responder({ type: "entity.too.large" }), erro(413, "Requisição muito grande."));
    assert.deepEqual(responder({ status: 415 }), erro(415, "Requisição inválida."));
    assert.deepEqual(responder({ code: "Z_DATA_ERROR" }), erro(400, "Requisição inválida."));
  });

  it("esconde o erro inesperado e registra no terminal", (t) => {
    const log = t.mock.method(console, "error", () => {});

    assert.deepEqual(responder(new Error("senha do banco: 123")), erro(500, "Erro interno do servidor"));
    assert.equal(log.mock.callCount(), 1);
  });
});
