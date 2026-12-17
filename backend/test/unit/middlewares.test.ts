import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Request, Response } from "express";
import type { UsuarioAutenticado } from "../../src/modules/auth/interfaces/auth.interfaces.js";
import { criarAutenticar } from "../../src/modules/auth/middlewares/autenticar.middleware.js";
import { autorizar } from "../../src/modules/auth/middlewares/autorizar.middleware.js";

const USUARIO: UsuarioAutenticado = {
  id: 1, email: "ana@empresa.com", perfil: "RH", ativo: true, versaoSessao: 2,
};

// O token falso diz id 1 e versão 2. Devolve o req e quantas vezes o next rodou
async function autenticar(authorization?: string, usuario: UsuarioAutenticado | null = USUARIO) {
  const middleware = criarAutenticar(
    { verificarToken: () => ({ id: 1, versao: 2 }) },
    { async buscarPorId() { return usuario; } },
  );
  const req = { headers: { authorization } } as Request;
  let seguiu = 0;
  await middleware(req, {} as Response, () => { seguiu++; });
  return { req, seguiu };
}

describe("autenticar", () => {
  it("preenche o req.usuario só com id, e-mail e perfil", async () => {
    const { req, seguiu } = await autenticar("Bearer abc");
    assert.deepEqual(req.usuario, { id: 1, email: "ana@empresa.com", perfil: "RH" });
    assert.equal(seguiu, 1);
  });

  it("recusa sem o cabeçalho Bearer", async () => {
    for (const cabecalho of [undefined, "abc", "Basic abc", "Bearer "]) {
      await assert.rejects(autenticar(cabecalho), { status: 401, codigo: "TOKEN_AUSENTE" });
    }
  });

  it("recusa usuário apagado, inativo ou que fez logout", async () => {
    for (const usuario of [null, { ...USUARIO, ativo: false }, { ...USUARIO, versaoSessao: 3 }]) {
      await assert.rejects(autenticar("Bearer abc", usuario), { status: 401, codigo: "TOKEN_INVALIDO" });
    }
  });
});

describe("autorizar", () => {
  const rodar = (usuario?: Request["usuario"]) => {
    let seguiu = false;
    autorizar("ADMIN", "RH")({ usuario } as Request, {} as Response, () => { seguiu = true; });
    return seguiu;
  };

  it("deixa passar o perfil da lista", () => {
    assert.equal(rodar({ id: 1, email: "a@b.com", perfil: "RH" }), true);
  });

  it("responde 401 sem usuário e 403 para outro perfil", () => {
    assert.throws(() => rodar(), { status: 401, codigo: "NAO_AUTENTICADO" });
    assert.throws(() => rodar({ id: 1, email: "a@b.com", perfil: "GESTOR" }), { status: 403, codigo: "ACESSO_NEGADO" });
  });
});
