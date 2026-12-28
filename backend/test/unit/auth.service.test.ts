import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import type {
  IHashProvider,
  ISessaoRepository,
  ITokenProvider,
  IUsuarioRepository,
  NovaSessao,
  Perfil,
  UsuarioRepositoryData,
} from "../../src/modules/auth/interfaces/auth.interfaces.js";
import { RefreshTokenProvider } from "../../src/modules/auth/providers/refresh-token.provider.js";
import { AuthService } from "../../src/modules/auth/services/auth.service.js";
import { aguardarTarefas } from "../../src/shared/tarefas/segundo-plano.js";

const CREDENCIAIS = { email: "ana@empresa.com", senha: "segredo1" };
const provedor = new RefreshTokenProvider();
const DIA = 24 * 60 * 60 * 1000;
const SETE_DIAS = 7 * DIA; // o prazo do requisito, não o do código

// Monta o service com repositórios falsos, em memória. Cada teste tem o seu
function montar(dados: Partial<UsuarioRepositoryData> = {}) {
  const usuario: UsuarioRepositoryData = {
    id: 1,
    email: CREDENCIAIS.email,
    senhaHash: `hash:${CREDENCIAIS.senha}`,
    perfil: "RH",
    ativo: true,
    versaoSessao: 0,
    pedirCodigo: false,
    ...dados,
  };
  const linhas: (NovaSessao & { id: number; usadoEm: Date | null })[] = [];
  const auditoria: string[] = [];

  const usuarios: IUsuarioRepository = {
    async buscarPorEmail(email) {
      return email === usuario.email ? { ...usuario } : null;
    },
    async buscarPorId() {
      return null;
    },
    async encerrarSessoes(_id, _ip, acao = "LOGOUT") {
      usuario.versaoSessao++;
      auditoria.push(acao);
    },
    async registrarAcesso(_id, acao) {
      auditoria.push(acao);
    },
  };

  // Sem bcrypt: o teste é das regras, não da criptografia
  const hash: IHashProvider = {
    async comparar(senha, gravado) {
      return gravado === `hash:${senha}`;
    },
    async gerarHash(senha) {
      return `hash:${senha}`;
    },
  };

  const tokens: ITokenProvider = {
    gerarToken: ({ id, versao }) => `jwt:${id}:${versao}`,
    verificarToken: () => {
      throw new Error("o AuthService não usa");
    },
  };

  const sessoes: ISessaoRepository = {
    async criar(sessao) {
      linhas.push({ ...sessao, id: linhas.length + 1, usadoEm: null });
    },
    async buscarPorHash(tokenHash) {
      const linha = linhas.find((l) => l.tokenHash === tokenHash);
      if (!linha) return null;
      return {
        ...linha,
        email: usuario.email,
        perfil: usuario.perfil as Perfil,
        ativo: usuario.ativo,
        versaoAtual: usuario.versaoSessao,
      };
    },
    async rotacionar(idAntigo, nova) {
      const linha = linhas.find((l) => l.id === idAntigo)!;
      if (linha.usadoEm) return false;
      linha.usadoEm = new Date();
      await this.criar(nova);
      return true;
    },
  };

  // O aparelho começa lembrado: os testes daqui são da sessão. Os do código ficam em segundo-fator
  const segundoFator = {
    aparelhoLembrado: async () => true,
    iniciar: async () => ({ etapa: "CODIGO" as const, desafio: "desafio", enviado: true }),
    conferir: async () => ({ usuario: { ...usuario }, aparelho: null }),
  };

  const service = new AuthService(usuarios, hash, tokens, sessoes, provedor, segundoFator);
  const login = async () => {
    const resultado = await service.autenticar(CREDENCIAIS, "ip");
    assert.ok(!("etapa" in resultado), "o login não devia pedir o código");
    return resultado;
  };
  const renovar = (token: string | undefined) => service.renovar(token, "ip");

  return { service, login, renovar, usuario, linhas, auditoria, sessoes, usuarios, hash, segundoFator };
}

// Confere o erro que chegaria ao cliente
const recusa = (promessa: Promise<unknown>, codigo = "SESSAO_INVALIDA", status = 401) =>
  assert.rejects(promessa, { status, codigo });

describe("login", () => {
  it("devolve os tokens, grava só o hash e audita", async () => {
    const { login, linhas, auditoria } = montar();
    const sessao = await login();

    assert.equal(sessao.accessToken, "jwt:1:0");
    assert.deepEqual(sessao.usuario, { id: 1, email: CREDENCIAIS.email, perfil: "RH" });
    assert.equal(linhas[0]!.tokenHash, provedor.gerarHash(sessao.refreshToken));
    assert.notEqual(linhas[0]!.tokenHash, sessao.refreshToken);
    assert.deepEqual(auditoria, ["LOGIN"]);
  });

  it("sem o aparelho lembrado, pede o código e não abre sessão", async () => {
    const { service, segundoFator, linhas, auditoria } = montar();
    segundoFator.aparelhoLembrado = async () => false;

    assert.deepEqual(await service.autenticar(CREDENCIAIS, "ip"), { etapa: "CODIGO", desafio: "desafio", enviado: true });
    assert.equal(linhas.length, 0);
    assert.deepEqual(auditoria, []);

    await service.confirmarCodigo({}, "ip");
    assert.equal(linhas.length, 1);
    assert.deepEqual(auditoria, ["LOGIN"]);
  });

  it("não pede o código a quem não é obrigado nem escolheu", async () => {
    const { login, segundoFator } = montar({ perfil: "GESTOR" });
    segundoFator.aparelhoLembrado = async () => false;
    await login();
  });

  it("aceita e-mail com espaços e maiúsculas", async () => {
    const { service } = montar();
    await service.autenticar({ ...CREDENCIAIS, email: "  ANA@Empresa.com " }, "ip");
  });

  it("recusa senha errada, audita e não abre sessão", async () => {
    const { service, linhas, auditoria } = montar();
    await recusa(service.autenticar({ ...CREDENCIAIS, senha: "errada1" }, "ip"), "CREDENCIAIS_INVALIDAS");

    assert.equal(linhas.length, 0);
    assert.deepEqual(auditoria, ["LOGIN_FALHOU"]);
  });

  it("responde à falha sem esperar a auditoria", async () => {
    const { service, usuarios } = montar();
    let gravar = () => {};
    usuarios.registrarAcesso = () => new Promise<void>((resolver) => { gravar = resolver; });

    const resposta = service.autenticar({ ...CREDENCIAIS, senha: "errada1" }, "ip").catch((erro) => erro.codigo);
    const primeiro = await Promise.race([resposta, esperar(200, "ESPEROU")]);
    gravar(); // solta a tarefa antes de conferir, para o teste não ficar preso

    assert.equal(primeiro, "CREDENCIAIS_INVALIDAS");
  });

  it("recusa a senha errada mesmo que a auditoria falhe", async (t) => {
    const log = t.mock.method(console, "error", () => {});
    const { service, usuarios } = montar();
    usuarios.registrarAcesso = async () => {
      throw new Error("banco fora");
    };

    await recusa(service.autenticar({ ...CREDENCIAIS, senha: "errada1" }, "ip"), "CREDENCIAIS_INVALIDAS");
    await aguardarTarefas();

    assert.equal(log.mock.callCount(), 1);
  });

  it("prepara a senha fictícia em qualquer login, e não só para e-mail desconhecido", async () => {
    const { login, hash } = montar();
    let pronta = false;
    hash.gerarHash = async (senha) => {
      await esperar(20);
      pronta = true;
      return `hash:${senha}`;
    };

    await login();

    assert.equal(pronta, true);
  });

  it("responde igual para e-mail desconhecido, sem auditar", async () => {
    const { service, auditoria } = montar();
    await recusa(service.autenticar({ ...CREDENCIAIS, email: "x@empresa.com" }, "ip"), "CREDENCIAIS_INVALIDAS");

    assert.deepEqual(auditoria, []);
  });

  it("recusa usuário inativo", async () => {
    const { login, linhas } = montar({ ativo: false });
    await recusa(login(), "USUARIO_INATIVO");

    assert.equal(linhas.length, 0);
  });

  it("recusa dados em formato inválido com 400", async () => {
    const { service } = montar();
    await recusa(service.autenticar({ email: "ana", senha: "123" }, "ip"), "VALIDACAO_INVALIDA", 400);
  });
});

describe("renovar", () => {
  it("troca o refresh token e dá mais 7 dias", async () => {
    const { login, renovar, linhas } = montar();
    const primeiro = await login();
    const segundo = await renovar(primeiro.refreshToken);

    assert.notEqual(segundo.refreshToken, primeiro.refreshToken);
    const restante = linhas[1]!.expiraEm.getTime() - Date.now();
    assert.ok(Math.abs(restante - SETE_DIAS) < 5000);
    await renovar(segundo.refreshToken); // o novo funciona
  });

  it("não passa de 30 dias desde o login, por mais que renove", async () => {
    const { login, renovar, linhas } = montar();
    const primeiro = await login();
    const inicio = new Date(Date.now() - 28 * DIA);
    linhas[0]!.iniciadaEm = inicio; // entrou há 28 dias e vem renovando

    const segundo = await renovar(primeiro.refreshToken);
    assert.equal(linhas[1]!.expiraEm.getTime(), inicio.getTime() + 30 * DIA); // 2 dias, e não 7
    await renovar(segundo.refreshToken);
    assert.equal(linhas[2]!.iniciadaEm.getTime(), inicio.getTime()); // renovar não recomeça a conta
  });

  it("recusa sem token ou com token desconhecido", async () => {
    const { renovar } = montar();
    await recusa(renovar(undefined));
    await recusa(renovar("inventado"));
  });

  it("recusa sessão expirada", async () => {
    const { login, renovar, linhas } = montar();
    const { refreshToken } = await login();
    linhas[0]!.expiraEm = new Date(Date.now() - 1);

    await recusa(renovar(refreshToken));
  });

  it("recusa usuário desativado depois do login", async () => {
    const { login, renovar, usuario } = montar();
    const { refreshToken } = await login();
    usuario.ativo = false;

    await recusa(renovar(refreshToken));
  });

  it("recusa depois do logout", async () => {
    const { service, login, renovar } = montar();
    const { refreshToken } = await login();
    await service.logout(1, "ip");

    await recusa(renovar(refreshToken));
  });

  it("reuso em menos de 10s: só 401, a sessão continua", async () => {
    const { login, renovar, linhas, auditoria } = montar();
    const primeiro = await login();
    const segundo = await renovar(primeiro.refreshToken);
    linhas[0]!.usadoEm = new Date(Date.now() - 9_000); // ainda dentro da tolerância

    await recusa(renovar(primeiro.refreshToken));
    await renovar(segundo.refreshToken);
    assert.ok(!auditoria.includes("TOKEN_REUTILIZADO"));
  });

  it("reuso depois de 10s: derruba tudo, uma vez só", async () => {
    const { login, renovar, linhas, auditoria } = montar();
    const primeiro = await login();
    const segundo = await renovar(primeiro.refreshToken);
    linhas[0]!.usadoEm = new Date(Date.now() - 11_000); // envelhece o uso, sem esperar

    await recusa(renovar(primeiro.refreshToken));
    await recusa(renovar(segundo.refreshToken));
    await recusa(renovar(primeiro.refreshToken));
    assert.equal(auditoria.filter((a) => a === "TOKEN_REUTILIZADO").length, 1);
  });

  it("recusa quando outra requisição gastou o token antes", async () => {
    const { login, renovar, sessoes } = montar();
    const { refreshToken } = await login();
    sessoes.rotacionar = async () => false;

    await recusa(renovar(refreshToken));
  });
});
