import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deflateSync } from "node:zlib";
import { conferirPdf } from "../../src/shared/regras/pdf.js";

// Monta um PDF com os objetos dados. Só o que a conferência lê: sem a tabela do fim
const pdf = (...partes: (string | Buffer)[]) =>
  Buffer.concat(["%PDF-1.7\n", ...partes, "\ntrailer <</Root 1 0 R>>\n%%EOF"].map((p) => (typeof p === "string" ? Buffer.from(p, "latin1") : p)));
const fluxo = (dicionario: string, conteudo: Buffer) => [`5 0 obj <<${dicionario}>>\nstream\n`, conteudo, "\nendstream endobj\n"];
// Objetos guardados dentro de um bloco comprimido, como faz a maioria dos programas
const comprimido = (texto: string, extra = "") =>
  fluxo(`/Type /ObjStm /Filter /FlateDecode${extra}`, deflateSync(Buffer.from(texto, "latin1")));

describe("conferência do PDF", () => {
  it("aceita PDF comum, com imagem, link e página inicial definida", async () => {
    const comum = pdf(
      "1 0 obj <</Type /Catalog /OpenAction [3 0 R /Fit]>> endobj\n",
      "2 0 obj <</Type /Annot /A <</S /URI /URI (https://empresa.com)>>>> endobj\n",
      ...comprimido("7 0 <</Type /Page>>"),
      ...fluxo("/Subtype /Image /Filter /DCTDecode", Buffer.from([0xff, 0xd8, 0xff, 0x00])),
    );
    assert.equal(await conferirPdf(comum), null);
  });

  it("recusa script, programa, arquivo embutido e envio de dados", async () => {
    for (const nome of ["JavaScript", "Launch", "EmbeddedFiles", "EmbeddedFile", "RichMedia", "XFA", "SubmitForm", "GoToR", "GoToE"]) {
      assert.equal(await conferirPdf(pdf(`1 0 obj <</S /${nome}/X 1>> endobj`)), "ATIVO", nome);
    }
  });

  it("não confunde nome parecido", async () => {
    assert.equal(await conferirPdf(pdf("1 0 obj <</LaunchDate (x) /XFAntigo 1>> endobj")), null);
  });

  it("acha o nome escrito com códigos e dentro de bloco comprimido", async () => {
    assert.equal(await conferirPdf(pdf("1 0 obj <</S /J#61va#53cript>> endobj")), "ATIVO");
    assert.equal(await conferirPdf(pdf(...comprimido("7 0 <</S /JavaScript /JS (app.alert(1))>>"))), "ATIVO");
    assert.equal(await conferirPdf(pdf(...comprimido("7 0 <</S /L#61unch>>"))), "ATIVO");
  });

  it("confere também o bloco comprimido cortado ou com sobra no fim", async () => {
    const inteiro = deflateSync(Buffer.from(`7 0 <</S /JavaScript>>${" ".repeat(5000)}`));
    const dicionario = "/Type /ObjStm /Filter /FlateDecode";
    assert.equal(await conferirPdf(pdf(...fluxo(dicionario, inteiro.subarray(0, -4)))), "ATIVO");
    assert.equal(await conferirPdf(pdf(...fluxo(dicionario, Buffer.concat([inteiro, Buffer.from("sobra")])))), "ATIVO");
  });

  it("recusa bloco de objetos estragado, que não dá para abrir", async () => {
    const estragado = Buffer.from([0x78, 0x9c, 0xff, 0xff, 0xff, 0xff]);
    assert.equal(await conferirPdf(pdf(...fluxo("/Type /ObjStm /Filter /FlateDecode", estragado))), "ILEGIVEL");
  });

  it("recusa PDF protegido, que não dá para conferir", async () => {
    assert.equal(await conferirPdf(pdf("trailer <</Encrypt 9 0 R>>")), "PROTEGIDO");
  });

  it("recusa bloco de objetos guardado de um jeito que a conferência não lê", async () => {
    assert.equal(await conferirPdf(pdf(...fluxo("/Type /ObjStm /Filter [/ASCIIHexDecode /FlateDecode]", Buffer.from("00")))), "ILEGIVEL");
    assert.equal(await conferirPdf(pdf(...comprimido("7 0 <<>>", " /DecodeParms <</Predictor 12>>"))), "ILEGIVEL");
  });

  // Decodificar o texto inteiro gastaria gigabytes de memória aqui e derrubaria a API
  it("aguenta um bloco enorme só de códigos", async () => {
    const codigos = deflateSync(Buffer.alloc(20 * 1024 * 1024, "/#2f"));
    const antes = process.memoryUsage().heapUsed;
    assert.equal(await conferirPdf(pdf(...fluxo("/Filter /FlateDecode", codigos))), null);
    assert.ok(process.memoryUsage().heapUsed - antes < 100 * 1024 * 1024);
  });

  it("desiste do arquivo que cresce demais ao abrir ou tem blocos demais", async () => {
    const bomba = deflateSync(Buffer.alloc(70 * 1024 * 1024));
    assert.equal(await conferirPdf(pdf(...fluxo("/Filter /FlateDecode", bomba))), "ILEGIVEL");
    assert.equal(await conferirPdf(pdf("stream\n".repeat(3000))), "ILEGIVEL");
  });
});
