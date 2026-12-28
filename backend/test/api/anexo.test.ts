import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { auditoriaDe, criar, dadosCargo, dadosColaborador, limparBanco, logar, PERFIS, subirApi, type Api } from "./ajuda.js";

const PDF = Buffer.from("%PDF-1.7 teste");
const TRES_MB = 3 * 1024 * 1024;
// Um PDF do tamanho pedido
const pdfDe = (tamanho: number) => {
  const arquivo = Buffer.alloc(tamanho);
  PDF.copy(arquivo);
  return arquivo;
};

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let cargoId: number;
let colaboradorId: number;
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  cargoId = (await criar(api, admin.token, "/api/cargos", dadosCargo())).id;
  colaboradorId = (await criar(api, admin.token, "/api/colaboradores", dadosColaborador(cargoId))).id;
});
afterEach(() => api.fechar());
after(() => pool.end());

// Pede em /api/anexos como ADMIN, a não ser que o teste passe outro token
const pedir = (caminho = "", opcoes: Parameters<Api["pedir"]>[1] = {}) =>
  api.pedir(`/api/anexos${caminho}`, { token: admin.token, ...opcoes });

function enviar(query: string, { token = admin.token, nome = "atestado.pdf", tipo = "application/pdf", corpo = PDF as unknown } = {}) {
  const headers = { "Content-Type": tipo, "X-Nome-Arquivo": encodeURIComponent(nome) };
  return pedir(`?${query}`, { metodo: "POST", token, corpo, headers });
}

const contrato = () => `colaboradorId=${colaboradorId}&tipo=CONTRATO`;
const dadosFalta = (troca: object = {}) => ({ colaboradorId, data: "2026-04-10", justificada: true, ...troca });
const dadosExame = (troca: object = {}) => ({
  colaboradorId, tipo: "PERIODICO", dataRealizacao: "2026-01-10", dataVencimento: "2027-01-10", ...troca,
});
const novaFalta = () => criar(api, admin.token, "/api/faltas", dadosFalta());
const novoExame = () => criar(api, admin.token, "/api/exames", dadosExame());
const total = async () => (await pool.query(`SELECT count(*)::int AS n FROM "Anexo"`)).rows[0].n;

describe("anexos: acesso", () => {
  it("todas as rotas exigem token", async () => {
    const rotas = [["GET", "?colaboradorId=1"], ["POST", "?faltaId=1"], ["GET", "/1/arquivo"], ["DELETE", "/1"]] as const;
    for (const [metodo, caminho] of rotas) {
      const r = await api.pedir(`/api/anexos${caminho}`, { metodo });
      assert.equal(r.status, 401, `${metodo} ${caminho}`);
    }
  });

  it("só ADMIN e RH listam, enviam, baixam e excluem", async () => {
    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const alvo = (await enviar(contrato())).corpo.data;
      const respostas = [
        await pedir(`?colaboradorId=${colaboradorId}`, { token }),
        await enviar(contrato(), { token }),
        await pedir(`/${alvo.id}/arquivo`, { token }),
        await pedir(`/${alvo.id}`, { metodo: "DELETE", token }),
      ];
      const esperado = perfil === "ADMIN" || perfil === "RH" ? [200, 201, 200, 200] : [403, 403, 403, 403];
      assert.deepEqual(respostas.map((r) => r.status), esperado, perfil);
    }
  });
});

describe("anexos: envio, download e exclusão", () => {
  it("guarda o arquivo, devolve os mesmos bytes como download e audita tudo", async () => {
    const enviado = await enviar(contrato(), { nome: "Contrato de admissão.pdf" });
    assert.equal(enviado.status, 201, enviado.corpo?.error);
    const { id, hash } = enviado.corpo.data;

    const [anexo] = (await pedir(`?colaboradorId=${colaboradorId}`)).corpo.data;
    assert.equal(anexo.nomeArquivo, "Contrato de admissão.pdf");
    assert.equal(anexo.tamanho, PDF.length);
    assert.equal("conteudo" in anexo, false);

    const arquivo = await pedir(`/${id}/arquivo`);
    assert.equal(arquivo.status, 200);
    assert.deepEqual(arquivo.bytes, PDF);
    assert.equal(arquivo.headers.get("content-type"), "application/pdf");
    assert.match(arquivo.headers.get("content-disposition")!, /^attachment;/);
    assert.equal(arquivo.headers.get("x-content-type-options"), "nosniff");
    assert.equal(arquivo.headers.get("cache-control"), "no-store");

    assert.equal((await pedir(`/${id}`, { metodo: "DELETE" })).status, 200);
    assert.equal((await pedir(`/${id}/arquivo`)).status, 404);
    assert.equal((await pedir(`/${id}`, { metodo: "DELETE" })).status, 404);

    // O download que deu 404 não é registrado
    const registros = await auditoriaDe("Anexo");
    assert.deepEqual(registros.map((r) => r.acao), ["CRIAR", "BAIXAR", "EXCLUIR"]);
    assert.ok(registros.every((r) => r.usuarioId === admin.id && r.entidadeId === id));
    assert.equal(registros[0].detalhes.hash, hash);
    assert.equal("conteudo" in registros[2].detalhes.anterior, false);
  });

  it("separa os anexos da falta, do exame e do colaborador", async () => {
    const falta = await novaFalta();
    const exame = await novoExame();
    await enviar(contrato());
    await enviar(`faltaId=${falta.id}`);
    await enviar(`exameId=${exame.id}`);

    const tipos = async (query: string) =>
      (await pedir(`?${query}`)).corpo.data.map((a: { tipo: string; colaboradorId: number }) => {
        assert.equal(a.colaboradorId, colaboradorId);
        return a.tipo;
      });
    assert.deepEqual(await tipos(`colaboradorId=${colaboradorId}`), ["CONTRATO"]);
    assert.deepEqual(await tipos(`faltaId=${falta.id}`), ["ATESTADO"]);
    assert.deepEqual(await tipos(`exameId=${exame.id}`), ["ASO"]);
  });
});

describe("anexos: recusas", () => {
  it("recusa arquivo grande, vazio, de outro formato ou sem destino, sem gravar", async () => {
    const casos = [
      [await enviar(contrato(), { corpo: pdfDe(TRES_MB + 1) }), 413],
      [await enviar(contrato(), { corpo: Buffer.alloc(0) }), 400],
      [await enviar(contrato(), { corpo: Buffer.from("<script></script>") }), 415],
      [await enviar(contrato(), { tipo: "image/png" }), 415],
      [await enviar(contrato(), { tipo: "application/json", corpo: { a: 1 } }), 400],
      [await enviar("faltaId=999"), 404],
      [await enviar("colaboradorId=999&tipo=CONTRATO"), 404],
    ] as const;
    for (const [r, status] of casos) assert.equal(r.status, status, r.corpo?.error);
    assert.equal(await total(), 0);
  });

  it("aceita um arquivo de exatamente 3 MB", async () => {
    const r = await enviar(contrato(), { corpo: pdfDe(TRES_MB) });
    assert.equal(r.status, 201, r.corpo?.error);
  });

  it("não passa de 10 anexos, nem com envios ao mesmo tempo", async () => {
    const respostas = await Promise.all(Array.from({ length: 12 }, () => enviar(contrato())));
    assert.deepEqual(respostas.map((r) => r.status).sort(), [...Array(10).fill(201), 409, 409]);
    assert.equal(await total(), 10);
  });
});

describe("anexos: junto com a falta e o exame", () => {
  it("excluir a falta ou o exame apaga os anexos deles, e o documento do colaborador fica", async () => {
    const falta = await novaFalta();
    const exame = await novoExame();
    await enviar(contrato());
    await enviar(`faltaId=${falta.id}`);
    await enviar(`exameId=${exame.id}`);

    for (const caminho of [`/api/faltas/${falta.id}`, `/api/exames/${exame.id}`]) {
      const r = await api.pedir(caminho, { metodo: "DELETE", token: admin.token });
      assert.equal(r.status, 200, r.corpo?.error);
    }
    assert.equal(await total(), 1);
    const excluidos = (await auditoriaDe("Anexo")).filter((r) => r.acao === "EXCLUIR");
    assert.deepEqual(excluidos.map((r) => r.detalhes.anterior.tipo), ["ATESTADO", "ASO"]);
    const { rows } = await pool.query(`SELECT tipo, "faltaId", "exameId" FROM "AnexoExcluido" ORDER BY id`);
    assert.deepEqual(rows, [
      { tipo: "ATESTADO", faltaId: falta.id, exameId: null },
      { tipo: "ASO", faltaId: null, exameId: exame.id },
    ]);
  });

  it("o anexo excluído sai da API, mas o arquivo fica guardado com quem excluiu", async () => {
    const { id } = (await enviar(contrato())).corpo.data;
    const antes = (await pool.query(`SELECT * FROM "Anexo" WHERE id = $1`, [id])).rows[0];
    const excluir = () => api.pedir(`/api/anexos/${id}`, { metodo: "DELETE", token: admin.token });

    assert.equal((await excluir()).status, 200);
    assert.equal((await excluir()).status, 404); // já saiu
    assert.equal(await total(), 0);

    const { rows } = await pool.query(`SELECT * FROM "AnexoExcluido"`);
    const { excluidoPorId, excluidoEm, ...guardado } = rows[0];
    assert.equal(rows.length, 1);
    assert.deepEqual(guardado, antes); // inclusive o conteúdo
    assert.equal(excluidoPorId, admin.id);
    assert.ok(excluidoEm instanceof Date);
  });

  it("trocar o colaborador da falta ou do exame leva os anexos junto", async () => {
    const outro = (await criar(api, admin.token, "/api/colaboradores",
      dadosColaborador(cargoId, { nome: "Bia Lima", cpf: "11144477735" }))).id;
    const falta = await novaFalta();
    const exame = await novoExame();
    await enviar(`faltaId=${falta.id}`);
    await enviar(`exameId=${exame.id}`);

    const editar = async (caminho: string, corpo: unknown) => {
      const r = await api.pedir(caminho, { metodo: "PUT", token: admin.token, corpo });
      assert.equal(r.status, 200, r.corpo?.error);
    };
    // Sem trocar a pessoa, nada muda nos anexos
    await editar(`/api/faltas/${falta.id}`, dadosFalta({ motivo: "Gripe" }));
    await editar(`/api/faltas/${falta.id}`, dadosFalta({ colaboradorId: outro }));
    await editar(`/api/exames/${exame.id}`, dadosExame({ colaboradorId: outro }));

    const { rows } = await pool.query(`SELECT DISTINCT "colaboradorId" FROM "Anexo"`);
    assert.deepEqual(rows, [{ colaboradorId: outro }]);
    const movidos = (await auditoriaDe("Anexo")).filter((r) => r.acao === "EDITAR");
    assert.deepEqual(movidos.map((r) => r.detalhes), [
      { anterior: { colaboradorId } },
      { anterior: { colaboradorId } },
    ]);
  });
});
