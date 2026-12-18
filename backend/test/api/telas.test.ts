import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { criarApp } from "../../src/app.js";
import { pool } from "../../src/shared/database/pool.js";

const PAGINA = "<!doctype html><title>DashPulse</title>";

describe("telas entregues pela API", () => {
  let raiz: string;
  let base: string;
  let fechar: () => void;

  before(async () => {
    // Um build de mentira: index.html e um arquivo em assets/, com um segredo do lado de fora
    raiz = await mkdtemp(join(tmpdir(), "dashpulse-telas-"));
    const telas = join(raiz, "dist");
    await mkdir(join(telas, "assets"), { recursive: true });
    await writeFile(join(telas, "index.html"), PAGINA);
    await writeFile(join(telas, "assets", "app-abc123.js"), "console.log(1)");
    await writeFile(join(raiz, "segredo.txt"), "segredo");

    const servidor = criarApp({ pastaTelas: telas }).listen(0, "127.0.0.1");
    await once(servidor, "listening");
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
    fechar = () => {
      servidor.closeAllConnections();
      servidor.close();
    };
  });

  after(async () => {
    fechar();
    await rm(raiz, { recursive: true, force: true });
    await pool.end();
  });

  const pedir = async (caminho: string, metodo = "GET") => {
    const resposta = await fetch(base + caminho, { method: metodo, redirect: "manual" });
    return { status: resposta.status, texto: await resposta.text(), headers: resposta.headers };
  };

  it("devolve o index.html na raiz e nas rotas das telas", async () => {
    for (const caminho of ["/", "/definir-senha", "/colaboradores/3"]) {
      const r = await pedir(caminho);
      assert.equal(r.status, 200, caminho);
      assert.equal(r.texto, PAGINA, caminho);
      assert.equal(r.headers.get("cache-control"), "no-cache", caminho);
    }
  });

  it("guarda os assets no cache por um ano", async () => {
    const r = await pedir("/assets/app-abc123.js");
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("cache-control"), "public, max-age=31536000, immutable");
  });

  it("manda os cabeçalhos de segurança com a tela", async () => {
    const { headers } = await pedir("/");
    assert.match(headers.get("content-security-policy")!, /default-src 'self'.*frame-ancestors 'none'/);
    assert.equal(headers.get("x-frame-options"), "DENY");
    assert.equal(headers.get("referrer-policy"), "no-referrer");
  });

  it("não troca o 404 da API nem o de um asset pela tela", async () => {
    for (const caminho of ["/api/inexistente", "/API/inexistente", "/assets/sumiu.js"]) {
      const r = await pedir(caminho);
      assert.equal(r.status, 404, caminho);
      assert.equal(r.headers.get("cache-control"), "no-store", caminho);
    }
    assert.equal((await pedir("/definir-senha", "POST")).status, 404);
  });

  it("não entrega arquivo fora da pasta", async () => {
    const r = await pedir("/..%2fsegredo.txt");
    assert.notEqual(r.texto, "segredo");
  });
});
