import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";
import { inspect } from "node:util";
import type { Request, Response } from "express";
import { DatabaseError } from "pg";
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

  errorHandler(erro, { method: "GET", originalUrl: "/x?busca=Ana" } as Request, res, () => {});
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

  // Erro como o pg entrega: a mensagem e o detalhe repetem o que a pessoa digitou
  const erroDoBanco = (code: string, message: string) =>
    Object.assign(new DatabaseError(message, 0, "error"), {
      code,
      table: "Colaborador",
      constraint: "Colaborador_cpf_key",
      detail: "Key (cpf)=(52998224725) already exists.",
      where: "unnamed portal parameter $1 = '52998224725'",
    });

  function logDe(t: TestContext, erro: unknown): string {
    const log = t.mock.method(console, "error", () => {});
    responder(erro);
    return log.mock.calls[0]!.arguments.map((parte) => inspect(parte)).join(" ");
  }

  it("registra o erro do banco sem os dados da linha nem a busca do endereço", (t) => {
    const texto = logDe(t, erroDoBanco("22P02", 'invalid input syntax for type integer: "52998224725"'));

    assert.doesNotMatch(texto, /52998224725|Ana/);
    assert.match(texto, /GET \/x\]/);
    assert.match(texto, /22P02/);
    assert.match(texto, /Colaborador_cpf_key/);
    assert.match(texto, /error-handler\.test/); // a pilha continua, para achar o ponto no código
  });

  it("mantém a mensagem quando o erro é de estrutura, como tabela que não existe", (t) => {
    assert.match(logDe(t, erroDoBanco("42P01", 'relation "Vale" does not exist')), /relation "Vale" does not exist/);
  });

  it("registra erro que não é do banco com a mensagem e o código", (t) => {
    const texto = logDe(t, Object.assign(new Error("sem conexão"), { code: "ECONNREFUSED", dados: "52998224725" }));

    assert.match(texto, /sem conexão/);
    assert.match(texto, /ECONNREFUSED/);
    assert.doesNotMatch(texto, /52998224725/);
  });
});
