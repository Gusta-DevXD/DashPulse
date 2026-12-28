import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import {
  auditoriaDe, criar, dadosCargo, dadosColaborador, ESTAGIO, limparBanco, logar, mudarStatus, PERFIS, subirApi,
  type Api,
} from "./ajuda.js";

// CPFs válidos, para cadastrar pessoas diferentes
const CPF_B = "11144477735";
const CPF_C = "12345678909";

let api: Api;
let admin: Awaited<ReturnType<typeof logar>>;
let cargoId: number; // 40 horas
beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  admin = await logar(api);
  cargoId = (await criar(api, admin.token, "/api/cargos", dadosCargo())).id;
});
afterEach(() => api.fechar());
after(() => pool.end());

// Pede em /api/colaboradores como ADMIN, a não ser que o teste passe outro token
const pedir = (caminho = "", opcoes: Parameters<Api["pedir"]>[1] = {}) =>
  api.pedir(`/api/colaboradores${caminho}`, { token: admin.token, ...opcoes });
const corpo = (troca: object = {}) => dadosColaborador(cargoId, troca);
const novo = (troca: object = {}) => criar(api, admin.token, "/api/colaboradores", corpo(troca));
const status = (id: number, ativo: unknown) => mudarStatus(api, admin.token, id, ativo);
const cargoDe30Horas = async () =>
  (await criar(api, admin.token, "/api/cargos", dadosCargo({ nome: "Estagiário", cargaHorariaSemanal: 30 }))).id as number;

describe("colaboradores: acesso", () => {
  it("todas as rotas exigem token", async () => {
    const rotas = [["GET", ""], ["GET", "/1"], ["POST", ""], ["POST", "/importar"], ["PUT", "/1"], ["PATCH", "/1/status"], ["PATCH", "/1/salario"]] as const;
    for (const [metodo, caminho] of rotas) {
      const r = await api.pedir(`/api/colaboradores${caminho}`, { metodo });
      assert.equal(r.status, 401, `${metodo} ${caminho}`);
    }
  });

  it("ADMIN e RH alteram, FINANCEIRO só muda o salário, GESTOR só consulta, FUNCIONARIO fica de fora", async () => {
    const { id } = await novo();
    // Ordem: listar, buscar, criar, editar, mudar status, mudar salário
    const esperado = {
      ADMIN: [200, 200, 201, 200, 200, 200],
      RH: [200, 200, 201, 200, 200, 200],
      FINANCEIRO: [200, 200, 403, 403, 403, 200],
      GESTOR: [200, 200, 403, 403, 403, 403],
      FUNCIONARIO: [403, 403, 403, 403, 403, 403],
    };

    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const cpf = perfil === "RH" ? CPF_C : CPF_B; // quem recebe 403 não chega a gravar
      const respostas = [
        await pedir("", { token }),
        await pedir(`/${id}`, { token }),
        await pedir("", { metodo: "POST", token, corpo: corpo({ cpf }) }),
        await pedir(`/${id}`, { metodo: "PUT", token, corpo: corpo() }),
        await pedir(`/${id}/status`, { metodo: "PATCH", token, corpo: { ativo: true } }),
        await pedir(`/${id}/salario`, { metodo: "PATCH", token, corpo: { salario: 3600 } }),
      ];
      assert.deepEqual(respostas.map((r) => r.status), esperado[perfil], perfil);
    }
  });

  it("o GESTOR não recebe CPF, contatos nem salário", async () => {
    const { id } = await novo({ email: "ana@empresa.com", telefone: "11912345678" });
    const { token } = await logar(api, "GESTOR");

    const lista = (await pedir("", { token })).corpo.data.itens;
    const um = (await pedir(`/${id}`, { token })).corpo.data;
    for (const pessoa of [lista[0], um]) {
      assert.equal(pessoa.nome, "Ana Souza");
      for (const campo of ["cpf", "email", "telefone", "salario"]) assert.equal(campo in pessoa, false, campo);
    }
    assert.equal((await pedir(`/${id}`)).corpo.data.cpf, "52998224725");
  });
});

describe("colaboradores: cadastro e edição", () => {
  it("normaliza os dados e não muda o dia das datas", async () => {
    const criado = await novo({
      nome: "  Ana Souza ", cpf: "529.982.247-25", email: " Ana@Empresa.COM ", telefone: "(11) 91234-5678",
    });

    assert.deepEqual(criado, {
      id: criado.id, nome: "Ana Souza", cpf: "52998224725", email: "ana@empresa.com", telefone: "(11) 91234-5678",
      dataAdmissao: "2026-03-01", tipoContrato: "CLT", salario: "3000.00", dataFim: null, ativo: true, cargoId,
    });
    assert.deepEqual((await pedir(`/${criado.id}`)).corpo.data, criado);
  });

  it("o PUT substitui os dados e não reativa quem está desativado", async () => {
    const { id } = await novo({ telefone: "11912345678" });
    await status(id, false);

    const r = await pedir(`/${id}`, { metodo: "PUT", corpo: corpo({ nome: "Ana Lima", salario: 3500.5 }) });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.data.nome, "Ana Lima");
    assert.equal(r.corpo.data.salario, "3500.50");
    assert.equal(r.corpo.data.telefone, null); // campo omitido é apagado
    assert.equal(r.corpo.data.ativo, false);
  });

  it("responde 400 para dados inválidos e 404 para quem não existe", async () => {
    const semCorpo = await pedir("", { metodo: "POST" });
    assert.equal(semCorpo.status, 400);
    assert.equal(semCorpo.corpo.error, "Envie os dados do colaborador.");
    assert.equal((await pedir("/abc")).status, 400);
    assert.equal((await status(1, "false")).status, 400);

    assert.equal((await pedir("/999")).status, 404);
    assert.equal((await pedir("/999", { metodo: "PUT", corpo: corpo({ cargoId: 999 }) })).status, 404);
    assert.equal((await status(999, true)).status, 404);
    assert.equal((await status(999, false)).status, 404);
  });

  it("recusa cargo que não existe, na criação e na edição", async () => {
    const { id } = await novo();
    const criacao = await pedir("", { metodo: "POST", corpo: corpo({ cpf: CPF_B, cargoId: 999 }) });
    const edicao = await pedir(`/${id}`, { metodo: "PUT", corpo: corpo({ cargoId: 999 }) });

    for (const r of [criacao, edicao]) {
      assert.equal(r.status, 400);
      assert.equal(r.corpo.error, "Cargo não encontrado.");
    }
  });

  it("recusa CPF repetido, com ou sem pontuação", async () => {
    await novo();
    const outro = await novo({ cpf: CPF_B });

    const criacao = await pedir("", { metodo: "POST", corpo: corpo({ cpf: "529.982.247-25" }) });
    const edicao = await pedir(`/${outro.id}`, { metodo: "PUT", corpo: corpo() });
    for (const r of [criacao, edicao]) {
      assert.equal(r.status, 409);
      assert.equal(r.corpo.error, "Já existe um colaborador com esse CPF.");
    }
    assert.equal((await pedir()).corpo.data.total, 2);
    assert.equal((await pedir(`/${outro.id}`)).corpo.data.cpf, CPF_B);
  });

  it("não tem exclusão: o colaborador só é desativado", async () => {
    const { id } = await novo();

    assert.equal((await pedir(`/${id}`, { metodo: "DELETE" })).status, 404);
    assert.equal((await status(id, false)).corpo.data.ativo, false);
    assert.equal((await pedir(`/${id}`)).corpo.data.ativo, false);
    assert.equal((await status(id, true)).corpo.data.ativo, true);
  });
});

describe("colaboradores: limite de 30 horas do estágio", () => {
  it("recusa estagiário em cargo de 40 horas, no cadastro e na edição", async () => {
    const criacao = await pedir("", { metodo: "POST", corpo: corpo(ESTAGIO) });
    assert.equal(criacao.status, 409);
    assert.equal((await pedir()).corpo.data.total, 0);

    const { id } = await novo();
    assert.equal((await pedir(`/${id}`, { metodo: "PUT", corpo: corpo(ESTAGIO) })).status, 409);
    assert.equal((await pedir(`/${id}`)).corpo.data.tipoContrato, "CLT");

    const emTrinta = corpo({ ...ESTAGIO, cargoId: await cargoDe30Horas() });
    assert.equal((await pedir(`/${id}`, { metodo: "PUT", corpo: emTrinta })).status, 200);
  });

  it("estagiário desativado pode mudar de cargo, mas não é reativado acima do limite", async () => {
    const { id } = await novo({ ...ESTAGIO, cargoId: await cargoDe30Horas() });
    await status(id, false);
    assert.equal((await pedir(`/${id}`, { metodo: "PUT", corpo: corpo(ESTAGIO) })).status, 200);

    assert.equal((await status(id, true)).status, 409);
    assert.equal((await pedir(`/${id}`)).corpo.data.ativo, false);
  });
});

describe("colaboradores: listagem", () => {
  // Cadastra fora de ordem, para conferir que a lista vem ordenada por nome
  const cadastrarTres = async () => {
    await novo({ nome: "Carla Dias" });
    const bruno = await novo({ nome: "Bruno Reis", cpf: CPF_B });
    await novo({ nome: "Ana Souza", cpf: CPF_C });
    await status(bruno.id, false);
  };
  const nomes = async (consulta: string) =>
    (await pedir(consulta)).corpo.data.itens.map((c: { nome: string }) => c.nome);

  it("filtra por trecho do nome e por situação", async () => {
    await cadastrarTres();

    assert.deepEqual(await nomes("?nome=SOU"), ["Ana Souza"]);
    assert.deepEqual(await nomes("?nome=%25"), []); // % é texto comum, não curinga
    assert.deepEqual(await nomes("?ativo=true"), ["Ana Souza", "Carla Dias"]);
    assert.deepEqual(await nomes("?ativo=false"), ["Bruno Reis"]);
    assert.deepEqual(await nomes("?nome=a&ativo=false"), []);
  });

  it("pagina, contando o total mesmo numa página vazia", async () => {
    await cadastrarTres();

    const padrao = (await pedir()).corpo.data;
    assert.deepEqual([padrao.pagina, padrao.porPagina, padrao.total], [1, 50, 3]);
    assert.deepEqual(await nomes("?porPagina=2"), ["Ana Souza", "Bruno Reis"]);
    assert.deepEqual(await nomes("?porPagina=2&pagina=2"), ["Carla Dias"]);

    const vazia = (await pedir("?porPagina=2&pagina=3")).corpo.data;
    assert.deepEqual(vazia, { itens: [], pagina: 3, porPagina: 2, total: 3 });

    for (const consulta of ["?porPagina=101", "?pagina=0", "?pagina=1&pagina=2", "?ativo=sim"]) {
      assert.equal((await pedir(consulta)).status, 400, consulta);
    }
  });
});

describe("colaboradores: importação", () => {
  const importar = (colaboradores: unknown[], confirmar = true, token = admin.token) =>
    pedir("/importar", { metodo: "POST", token, corpo: { confirmar, colaboradores } });
  const total = async () => (await pedir()).corpo.data.total;

  it("só ADMIN e RH importam", async () => {
    for (const perfil of PERFIS) {
      const { token } = perfil === "ADMIN" ? admin : await logar(api, perfil);
      const esperado = ["ADMIN", "RH"].includes(perfil) ? 200 : 403;
      assert.equal((await importar([corpo()], false, token)).status, esperado, perfil);
    }
  });

  it("confere sem gravar e depois grava todos, com auditoria", async () => {
    const lista = [corpo({ dataAdmissao: "2020-05-10" }), corpo({ nome: "Bruno Reis", cpf: CPF_B })];

    assert.deepEqual((await importar(lista, false)).corpo.data, { importados: 0, erros: [] });
    assert.equal(await total(), 0);
    assert.deepEqual(await auditoriaDe("Colaborador"), []);

    assert.deepEqual((await importar(lista)).corpo.data, { importados: 2, erros: [] });
    const { itens } = (await pedir()).corpo.data;
    assert.deepEqual(itens.map((c: { nome: string; dataAdmissao: string }) => [c.nome, c.dataAdmissao]), [
      ["Ana Souza", "2020-05-10"], ["Bruno Reis", "2026-03-01"],
    ]);
    const base = { usuarioId: admin.id, acao: "CRIAR", detalhes: { origem: "importacao" } };
    assert.deepEqual(await auditoriaDe("Colaborador"), itens.map((c: { id: number }) => ({ ...base, entidadeId: c.id })));
  });

  it("um erro no meio da lista impede todos, inclusive CPF já cadastrado", async () => {
    await novo();
    const r = await importar([
      corpo({ cpf: CPF_B }),
      corpo(), // já está no banco
      corpo({ cpf: CPF_C, cargoId: 999 }),
    ]);

    assert.equal(r.status, 200);
    assert.deepEqual(r.corpo.data, {
      importados: 0,
      erros: [
        { indice: 1, mensagem: "Já existe um colaborador com esse CPF." },
        { indice: 2, mensagem: "Cargo não encontrado." },
      ],
    });
    assert.equal(await total(), 1);
  });

  it("desfaz tudo se o banco recusar uma pessoa no meio", async () => {
    // Duas importações iguais ao mesmo tempo: uma entra inteira, a outra não deixa nada
    const lista = [corpo(), corpo({ cpf: CPF_B }), corpo({ cpf: CPF_C })];
    const respostas = await Promise.all([importar(lista), importar(lista)]);

    assert.equal(respostas.filter((r) => r.corpo.data?.importados === 3).length, 1);
    assert.equal(await total(), 3);
    assert.equal((await auditoriaDe("Colaborador")).length, 3);
  });
});

describe("colaboradores: salário", () => {
  const mudarSalario = (id: number, salario: unknown, token = admin.token) =>
    pedir(`/${id}/salario`, { metodo: "PATCH", token, corpo: { salario } });
  const ligar = (id: number, usuarioId: number) =>
    pool.query(`UPDATE "Colaborador" SET "usuarioId" = $1 WHERE id = $2`, [usuarioId, id]);

  it("a rota muda só o salário e guarda o anterior na auditoria", async () => {
    const criado = await novo();
    const financeiro = await logar(api, "FINANCEIRO");
    // Os outros campos do corpo são ignorados
    const r = await pedir(`/${criado.id}/salario`, { metodo: "PATCH", token: financeiro.token, corpo: { salario: 4000.5, nome: "Outra" } });
    assert.deepEqual(r.corpo.data, { ...criado, salario: "4000.50" });
    assert.deepEqual((await auditoriaDe("Colaborador")).at(-1), {
      usuarioId: financeiro.id, entidadeId: criado.id, acao: "EDITAR", detalhes: { anterior: criado },
    });
  });

  it("recusa valor inválido e colaborador que não existe", async () => {
    const { id } = await novo();
    for (const salario of [0, -1, 10.001, "3500", null, undefined]) assert.equal((await mudarSalario(id, salario)).status, 400, String(salario));
    assert.equal((await mudarSalario(9999, 3000)).status, 404);
  });

  it("ninguém muda o próprio salário, por nenhuma das rotas", async () => {
    const { id } = await novo();
    for (const perfil of ["ADMIN", "RH", "FINANCEIRO"] as const) {
      const autor = perfil === "ADMIN" ? admin : await logar(api, perfil);
      await ligar(id, autor.id);
      const r = await mudarSalario(id, 9000, autor.token);
      assert.deepEqual([r.status, r.corpo.error], [409, "Você não pode alterar o seu próprio salário: peça a outra pessoa autorizada."], perfil);
      if (perfil === "FINANCEIRO") continue; // não abre a edição do cadastro
      assert.equal((await pedir(`/${id}`, { metodo: "PUT", token: autor.token, corpo: corpo({ salario: 9000 }) })).status, 409, perfil);
      // O resto do próprio cadastro continua liberado
      const { status: ok } = await pedir(`/${id}`, { metodo: "PUT", token: autor.token, corpo: corpo({ telefone: "11912345678" }) });
      assert.equal(ok, 200, perfil);
    }
    assert.equal((await pedir(`/${id}`)).corpo.data.salario, "3000.00");
  });
});

describe("colaboradores: auditoria", () => {
  it("registra quem criou, editou, desativou e reativou", async () => {
    const criado = await novo();
    await pedir(`/${criado.id}`, { metodo: "PUT", corpo: corpo({ salario: 4000 }) });
    await pedir(); // leitura não é registrada
    await status(criado.id, false);
    await status(criado.id, true);

    const base = { usuarioId: admin.id, entidadeId: criado.id };
    assert.deepEqual(await auditoriaDe("Colaborador"), [
      { ...base, acao: "CRIAR", detalhes: null },
      { ...base, acao: "EDITAR", detalhes: { anterior: criado } },
      { ...base, acao: "DESATIVAR", detalhes: null },
      { ...base, acao: "ATIVAR", detalhes: null },
    ]);
  });
});
