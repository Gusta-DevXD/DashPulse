import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Perfil } from "../../src/modules/auth/interfaces/auth.interfaces.js";
import type { AcaoAuditoria } from "../../src/shared/database/auditoria.js";
import { entidadesDe, ultimasOperacoes, type RegistroAlteracao } from "../../src/shared/regras/alteracoes.js";

let id = 0;
// Os registros de uma operação ("Entidade.ACAO"), na ordem em que o código os grava.
// O minuto é o início da transação: igual em todos
const operacao = (minuto: number, gravados: string[], autor = "ana@empresa.com"): RegistroAlteracao[] =>
  gravados.map((gravado) => {
    const [entidade, acao] = gravado.split(".") as [string, AcaoAuditoria];
    return { id: ++id, quando: new Date(Date.UTC(2026, 11, 29, 12, minuto)), autor, entidade, acao };
  });

// Como o banco entrega: do mais novo para o mais antigo
const listar = (registros: RegistroAlteracao[], perfil: Perfil = "ADMIN") =>
  ultimasOperacoes([...registros].reverse(), perfil).map((o) => `${o.entidade}.${o.acao} x${o.quantidade}`);

describe("ultimasOperacoes", () => {
  it("o que foi salvo junto vira uma linha, a do registro mais importante", () => {
    const casos: [string, string[], string][] = [
      ["férias aprovadas", ["Ausencia.CRIAR", "Solicitacao.APROVAR"], "Solicitacao.APROVAR x1"],
      ["atestado que vira faltas", ["Falta.EDITAR", "Falta.CRIAR", "Falta.CRIAR", "Solicitacao.APROVAR"], "Solicitacao.APROVAR x1"],
      ["atestado que vira afastamento", ["Anexo.EXCLUIR", "Falta.EXCLUIR", "Ausencia.CRIAR", "Solicitacao.APROVAR"], "Solicitacao.APROVAR x1"],
      ["falta excluída com dois anexos", ["Anexo.EXCLUIR", "Anexo.EXCLUIR", "Falta.EXCLUIR"], "Falta.EXCLUIR x1"],
      ["exame que mudou de colaborador", ["Anexo.EDITAR", "Exame.EDITAR"], "Exame.EDITAR x1"],
      ["colaborador desativado com o login", ["Colaborador.DESATIVAR", "Usuario.DESATIVAR"], "Colaborador.DESATIVAR x1"],
    ];
    for (const [nome, gravados, esperado] of casos) assert.deepEqual(listar(operacao(0, gravados)), [esperado], nome);
  });

  it("a importação conta as pessoas", () => {
    assert.deepEqual(listar(operacao(0, ["Colaborador.CRIAR", "Colaborador.CRIAR", "Colaborador.CRIAR"])), ["Colaborador.CRIAR x3"]);
  });

  it("autor ou hora diferente é outra operação", () => {
    const registros = [...operacao(0, ["Cargo.CRIAR"]), ...operacao(0, ["Cargo.CRIAR"], "bia@empresa.com"), ...operacao(1, ["Cargo.CRIAR"], "bia@empresa.com")];
    assert.deepEqual(listar(registros), ["Cargo.CRIAR x1", "Cargo.CRIAR x1", "Cargo.CRIAR x1"]);
  });

  it("pedido e cancelamento do funcionário saem inteiros, com o anexo do atestado", () => {
    assert.deepEqual(listar(operacao(0, ["Solicitacao.CRIAR"])), []);
    assert.deepEqual(listar(operacao(0, ["Solicitacao.CRIAR", "Anexo.CRIAR"])), []);
    assert.deepEqual(listar(operacao(0, ["Anexo.EXCLUIR", "Solicitacao.CANCELAR"])), []);
  });

  it("alteração de usuário é só do ADMIN; a do colaborador desativado com o login o RH também vê", () => {
    const usuario = operacao(0, ["Usuario.EDITAR"]);
    const colaborador = operacao(1, ["Colaborador.DESATIVAR", "Usuario.DESATIVAR"]);
    assert.deepEqual(listar([...usuario, ...colaborador], "ADMIN"), ["Colaborador.DESATIVAR x1", "Usuario.EDITAR x1"]);
    assert.deepEqual(listar([...usuario, ...colaborador], "RH"), ["Colaborador.DESATIVAR x1"]);
  });

  it("o que não está na lista não aparece: acesso, senha, download, marcação e entidade nova", () => {
    const fora = ["Usuario.LOGIN", "Usuario.TROCAR_SENHA", "Usuario.ENVIAR_CONVITE", "Anexo.BAIXAR", "Marcacao.CRIAR", "Novidade.CRIAR"];
    assert.deepEqual(listar(fora.flatMap((gravado, minuto) => operacao(minuto, [gravado]))), []);
  });

  it("mostra as 8 mais novas, contadas depois do filtro do perfil", () => {
    // 10 feriados e, por cima, 5 usuários que o RH não vê
    const feriados = Array.from({ length: 10 }, (_, minuto) => operacao(minuto, ["Feriado.CRIAR"])).flat();
    const usuarios = Array.from({ length: 5 }, (_, i) => operacao(10 + i, ["Usuario.CRIAR"])).flat();
    const doRh = ultimasOperacoes([...feriados, ...usuarios].reverse(), "RH");
    assert.deepEqual(doRh.map((o) => o.quando.getUTCMinutes()), [9, 8, 7, 6, 5, 4, 3, 2]);
  });
});

describe("entidadesDe", () => {
  it("o RH não busca os usuários; marcação de ponto ninguém busca", () => {
    assert.equal(entidadesDe("ADMIN").includes("Usuario"), true);
    assert.equal(entidadesDe("RH").includes("Usuario"), false);
    assert.equal(entidadesDe("RH").includes("Colaborador"), true);
    assert.equal(entidadesDe("ADMIN").includes("Marcacao"), false);
  });
});
