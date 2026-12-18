import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CargoSchema } from "../../src/modules/cargo/dto/cargo.dto.js";
import { ColaboradorSchema, FiltroSchema } from "../../src/modules/colaborador/dto/colaborador.dto.js";

const CARGO = { nome: "Analista", salarioReferencia: 3500, cargaHorariaSemanal: 40 };
const PESSOA = {
  nome: "Bia", cpf: "52998224725", dataAdmissao: "2025-01-10",
  tipoContrato: "CLT", salario: 2000, cargoId: 1,
};

const cargoAceita = (troca: object) => CargoSchema.safeParse({ ...CARGO, ...troca }).success;
const pessoaAceita = (troca: object) => ColaboradorSchema.safeParse({ ...PESSOA, ...troca }).success;

// Data a tantos anos de hoje, em AAAA-MM-DD
function daquiA(anos: number, dias = 0) {
  const data = new Date();
  data.setUTCFullYear(data.getUTCFullYear() + anos);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

describe("CargoSchema", () => {
  it("tira espaços e grava descrição vazia como null", () => {
    const cargo = CargoSchema.parse({ ...CARGO, nome: "  Analista  ", descricao: "   " });
    assert.equal(cargo.nome, "Analista");
    assert.equal(cargo.descricao, null);
  });

  it("recusa nome vazio, invisível, longo ou com controle", () => {
    for (const nome of ["", "   ", "\u200B", "a".repeat(101), "a\u0000", "a\u202Eb"]) {
      assert.equal(cargoAceita({ nome }), false, JSON.stringify(nome));
    }
    assert.equal(cargoAceita({ nome: "a".repeat(100) }), true);
  });

  it("aceita quebra de linha só na descrição, até 500 caracteres", () => {
    assert.equal(cargoAceita({ descricao: "linha 1\nlinha 2" }), true);
    assert.equal(cargoAceita({ descricao: "a".repeat(501) }), false);
  });

  it("limita salário e carga horária", () => {
    for (const salarioReferencia of [0, -1, 100_000_000, 10.001, "3500"]) {
      assert.equal(cargoAceita({ salarioReferencia }), false, String(salarioReferencia));
    }
    for (const cargaHorariaSemanal of [0, 45, 20.5]) {
      assert.equal(cargoAceita({ cargaHorariaSemanal }), false, String(cargaHorariaSemanal));
    }
    assert.equal(cargoAceita({ salarioReferencia: 99999999.99, cargaHorariaSemanal: 44 }), true);
  });
});

describe("ColaboradorSchema", () => {
  it("guarda o CPF só com números", () => {
    assert.equal(ColaboradorSchema.parse({ ...PESSOA, cpf: "529.982.247-25" }).cpf, "52998224725");
  });

  it("recusa CPF com dígito errado, repetido ou mal formatado", () => {
    for (const cpf of ["52998224724", "11111111111", "529982247-25", "5299822472", "abc"]) {
      assert.equal(pessoaAceita({ cpf }), false, cpf);
    }
  });

  it("normaliza e-mail e telefone vazios", () => {
    const pessoa = ColaboradorSchema.parse({ ...PESSOA, email: " BIA@Empresa.com ", telefone: "" });
    assert.equal(pessoa.email, "bia@empresa.com");
    assert.equal(pessoa.telefone, null);
    assert.equal(pessoaAceita({ email: "bia@" }), false);
    assert.equal(pessoaAceita({ telefone: "ligar" }), false);
    assert.equal(pessoaAceita({ telefone: "()" }), false);
  });

  it("limita a data de admissão entre 1900 e um ano à frente", () => {
    assert.equal(pessoaAceita({ dataAdmissao: "1899-12-31" }), false);
    assert.equal(pessoaAceita({ dataAdmissao: "2025-02-30" }), false);
    assert.equal(pessoaAceita({ dataAdmissao: daquiA(1) }), true);
    assert.equal(pessoaAceita({ dataAdmissao: daquiA(1, 1) }), false);
  });

  it("exige término no estágio, depois da admissão", () => {
    const estagio = { tipoContrato: "ESTAGIO" };
    assert.equal(pessoaAceita(estagio), false);
    assert.equal(pessoaAceita({ ...estagio, dataFim: PESSOA.dataAdmissao }), false);
    assert.equal(pessoaAceita({ ...estagio, dataFim: "2025-01-11" }), true);
  });
});

describe("FiltroSchema", () => {
  it("converte o texto da URL", () => {
    assert.deepEqual(FiltroSchema.parse({ ativo: "false", pagina: "2", porPagina: "100" }), { ativo: false, pagina: 2, porPagina: 100 });
  });

  it("recusa valores fora do formato", () => {
    for (const filtro of [{ pagina: "0" }, { pagina: "1.5" }, { pagina: ["1", "2"] }, { porPagina: "101" }, { ativo: "1" }]) {
      assert.equal(FiltroSchema.safeParse(filtro).success, false, JSON.stringify(filtro));
    }
  });
});
