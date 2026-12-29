import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import type { Destino } from "../../src/modules/anexo/dto/anexo.dto.js";
import type { Anexo, ConferenciaAnexo, IAnexoRepository, NovoAnexo } from "../../src/modules/anexo/interfaces/anexo.interfaces.js";
import { AnexoService } from "../../src/modules/anexo/services/anexo.service.js";
import { extensaoCombina, formatoDoConteudo } from "../../src/shared/arquivos/conferir-arquivo.js";

const PDF = Buffer.from("%PDF-1.7 teste");
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const HTML = Buffer.from("<script>alert(1)</script>");

const LIVRE: ConferenciaAnexo = { colaboradorId: 1, quantidade: 0 };
const ANEXO: Anexo = {
  id: 1, colaboradorId: 1, faltaId: 5, exameId: null, solicitacaoId: null, tipo: "ATESTADO", nomeArquivo: "atestado.pdf",
  formato: "application/pdf", tamanho: PDF.length, hash: "abc", enviadoPorId: 1, enviadoEm: new Date(),
};
const arquivo = (troca: object = {}) => ({ corpo: PDF as unknown, formato: "application/pdf", nome: "atestado.pdf", ...troca });

// Repository falso: o banco devolve "conferencia" na transação e guarda o que seria gravado
function montar(conferencia = LIVRE, trocas: Partial<IAnexoRepository> = {}) {
  const gravados: { destino: Destino; anexo: NovoAnexo }[] = [];
  const repository: IAnexoRepository = {
    async listar() { return [ANEXO]; },
    async criar(destino, anexo, _usuarioId, validar) {
      validar(conferencia);
      gravados.push({ destino, anexo });
      return ANEXO;
    },
    async baixar() { return { nomeArquivo: "atestado.pdf", formato: "application/pdf", conteudo: PDF }; },
    async excluir(_id, _usuarioId, validar) {
      validar(ANEXO);
      return true;
    },
    ...trocas,
  };
  return { service: new AnexoService(repository), gravados };
}

describe("formato do arquivo", () => {
  it("reconhece PDF, JPEG e PNG pelos primeiros bytes, e mais nada", () => {
    assert.equal(formatoDoConteudo(PDF), "application/pdf");
    assert.equal(formatoDoConteudo(JPEG), "image/jpeg");
    assert.equal(formatoDoConteudo(PNG), "image/png");
    for (const outro of [HTML, Buffer.alloc(0), Buffer.from("PK\u0003\u0004"), Buffer.from("%PD")]) {
      assert.equal(formatoDoConteudo(outro), null);
    }
  });

  it("a extensão precisa ser do formato, sem diferenciar maiúsculas", () => {
    assert.equal(extensaoCombina("FOTO.JPG", "image/jpeg"), true);
    assert.equal(extensaoCombina("foto.jpeg", "image/jpeg"), true);
    assert.equal(extensaoCombina("contrato.html", "application/pdf"), false);
    assert.equal(extensaoCombina("contrato", "application/pdf"), false);
  });
});

describe("AnexoService", () => {
  it("a API define o tipo na falta e no exame; no colaborador, quem envia escolhe", async () => {
    const { service, gravados } = montar();
    await service.enviar({ faltaId: "5" }, arquivo(), 1);
    await service.enviar({ exameId: "7" }, arquivo(), 1);
    await service.enviar({ colaboradorId: "3", tipo: "CONTRATO" }, arquivo(), 1);
    assert.deepEqual(gravados.map(({ destino, anexo }) => [destino, anexo.tipo]), [
      [{ entidade: "Falta", id: 5 }, "ATESTADO"],
      [{ entidade: "Exame", id: 7 }, "ASO"],
      [{ entidade: "Colaborador", id: 3 }, "CONTRATO"],
    ]);
  });

  it("recusa PDF com conteúdo ativo ou protegido, sem gravar", async () => {
    const { service, gravados } = montar();
    for (const [trecho, mensagem] of [["/S /JavaScript ", /Salvar como PDF/], ["/Encrypt 9 0 R", /sem proteção/]] as const) {
      const corpo = Buffer.from(`%PDF-1.7 <<${trecho}>>`);
      await assert.rejects(service.enviar({ faltaId: "5" }, arquivo({ corpo }), 1), {
        status: 415, codigo: "PDF_RECUSADO", message: mensagem,
      });
    }
    assert.equal(gravados.length, 0);
  });

  it("guarda o nome decodificado, o tamanho e o hash do conteúdo", async () => {
    const { service, gravados } = montar();
    const nome = encodeURIComponent("Atestado médico.pdf");
    await service.enviar({ faltaId: "5" }, arquivo({ nome, formato: "application/pdf; charset=binary" }), 1);
    const { anexo } = gravados[0]!;
    assert.equal(anexo.nomeArquivo, "Atestado médico.pdf");
    assert.equal(anexo.tamanho, PDF.length);
    assert.equal(anexo.hash, createHash("sha256").update(PDF).digest("hex"));
  });

  it("recusa destino, tipo ou nome inválidos, sem ir ao banco", async () => {
    const { service } = montar(LIVRE, { criar: () => assert.fail("não deveria gravar") });
    const filtros = [
      {}, { colaboradorId: "1", faltaId: "5" }, { colaboradorId: "abc", tipo: "CONTRATO" },
      { colaboradorId: "1" }, { colaboradorId: "1", tipo: "ATESTADO" }, { faltaId: "5", tipo: "CONTRATO" },
    ];
    for (const filtro of filtros) {
      await assert.rejects(service.enviar(filtro, arquivo(), 1), { status: 400, codigo: "VALIDACAO_INVALIDA" }, JSON.stringify(filtro));
    }
    const nomes = [undefined, "", "%20", "a%2Fb.pdf", "a%5Cb.pdf", "a%00.pdf", "%E0%A4%A", `${"a".repeat(147)}.pdf`];
    for (const nome of nomes) {
      await assert.rejects(service.enviar({ faltaId: "5" }, arquivo({ nome }), 1), { status: 400, codigo: "VALIDACAO_INVALIDA" }, String(nome));
    }
  });

  it("recusa arquivo vazio, de outro formato ou que não combina com o informado", async () => {
    const { service } = montar(LIVRE, { criar: () => assert.fail("não deveria gravar") });
    for (const corpo of [undefined, {}, Buffer.alloc(0)]) {
      await assert.rejects(service.enviar({ faltaId: "5" }, arquivo({ corpo }), 1), { status: 400, codigo: "ARQUIVO_VAZIO" });
    }
    const invalidos = [
      { corpo: HTML }, // HTML disfarçado de PDF
      { formato: "image/png" }, // o informado não bate com os bytes
      { formato: undefined },
      { nome: "atestado.html" },
    ];
    for (const troca of invalidos) {
      await assert.rejects(service.enviar({ faltaId: "5" }, arquivo(troca), 1), { status: 415, codigo: "FORMATO_INVALIDO" });
    }
  });

  it("recusa destino inexistente e o 11º anexo", async () => {
    const semDono = montar({ colaboradorId: null, quantidade: 0 });
    await assert.rejects(semDono.service.enviar({ faltaId: "5" }, arquivo(), 1), { status: 404, message: "Falta não encontrada." });

    const cheio = montar({ colaboradorId: 1, quantidade: 10 });
    await assert.rejects(cheio.service.enviar({ faltaId: "5" }, arquivo(), 1), { status: 409, codigo: "LIMITE_ANEXOS" });
    assert.equal(cheio.gravados.length, 0);

    const { service, gravados } = montar({ colaboradorId: 1, quantidade: 9 });
    await service.enviar({ faltaId: "5" }, arquivo(), 1);
    assert.equal(gravados.length, 1);
  });

  it("responde 404 ao baixar ou excluir o que não existe, e 400 para id inválido", async () => {
    const { service } = montar(LIVRE, { baixar: async () => null, excluir: async () => false });
    await assert.rejects(service.baixar("9", 1), { status: 404, codigo: "ANEXO_NAO_ENCONTRADO" });
    await assert.rejects(service.excluir("9", 1), { status: 404, codigo: "ANEXO_NAO_ENCONTRADO" });
    await assert.rejects(service.baixar("abc", 1), { status: 400 });
  });
});
