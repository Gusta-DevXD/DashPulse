import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { setTimeout as esperar } from "node:timers/promises";
import bcrypt from "bcrypt";
import { criarApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import type { Perfil } from "../../src/modules/auth/interfaces/auth.interfaces.js";
import type { Email } from "../../src/shared/email/enviador.js";
import { pool } from "../../src/shared/database/pool.js";
import { aguardarTarefas } from "../../src/shared/tarefas/segundo-plano.js";
import { urlDeTeste } from "../trava.js";

export const SENHA = "segredo1";

export async function limparBanco() {
  urlDeTeste(env.DATABASE_URL); // a trava fica junto do comando que apaga
  await aguardarTarefas(); // o que o teste anterior deixou em segundo plano não cai neste
  await pool.query(`TRUNCATE "LimiteTentativa", "CodigoLogin", "AparelhoLembrado","Solicitacao", "ItemVale", "FechamentoVale", "ValeColaborador", "TipoVale", "Anexo", "AnexoExcluido", "TokenSenha", "SessaoRefresh", "LogAuditoria", "Exame", "Ausencia", "Falta", "Marcacao", "AjusteHoras", "Colaborador", "Horario", "Feriado", "Cargo", "EventoParticipante", "Evento", "Usuario" RESTART IDENTITY CASCADE`);
}

export async function criarUsuario(perfil: Perfil = "ADMIN", { ativo = true } = {}) {
  const email = `${perfil.toLowerCase()}@empresa.com`;
  const hash = await bcrypt.hash(SENHA, 4); // custo baixo, só para o teste ser rápido
  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO "Usuario" (email, "senhaHash", perfil, ativo) VALUES ($1, $2, $3, $4) RETURNING id`,
    [email, hash, perfil, ativo],
  );
  return { id: rows[0]!.id, email };
}

interface Pedido {
  metodo?: string;
  corpo?: unknown; // texto e bytes vão como estão; o resto vira JSON
  token?: string;
  cookie?: string | undefined;
  headers?: Record<string, string>;
}

// Sobe uma API nova numa porta livre. Cada uma começa com o limite de tentativas zerado
export async function subirApi({ limitePorMinuto }: { limitePorMinuto?: number } = {}) {
  // E-mails "enviados" ficam na memória para o teste ler o link
  const emails: Email[] = [];
  const servidor = criarApp({
    email: { enviar: async (email) => void emails.push(email) },
    ...(limitePorMinuto ? { limitePorMinuto } : {}),
  }).listen(0, "127.0.0.1");
  await once(servidor, "listening");
  const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;

  async function pedir(caminho: string, { metodo = "GET", corpo, token, cookie, headers = {} }: Pedido = {}) {
    const enviados: Record<string, string> = { ...headers };
    if (corpo !== undefined) enviados["Content-Type"] ??= "application/json"; // o teste pode mandar outro
    if (token) enviados["Authorization"] = `Bearer ${token}`;
    if (cookie) enviados["Cookie"] = cookie;

    const resposta = await fetch(base + caminho, {
      method: metodo,
      headers: enviados,
      body:
        corpo === undefined ? null
        : typeof corpo === "string" ? corpo
        : Buffer.isBuffer(corpo) ? new Uint8Array(corpo)
        : JSON.stringify(corpo),
    });
    const bytes = Buffer.from(await resposta.arrayBuffer());
    const json = resposta.headers.get("content-type")?.includes("application/json");
    const setCookie = resposta.headers.get("set-cookie") ?? "";

    return {
      status: resposta.status,
      corpo: json && bytes.length ? JSON.parse(bytes.toString("utf8")) : null,
      bytes, // o corpo cru, para o download
      headers: resposta.headers,
      setCookie,
      cookie: setCookie.split(";")[0]!, // só o "nome=valor", para mandar no próximo pedido
    };
  }

  function fechar() {
    servidor.closeAllConnections();
    servidor.close();
  }

  return { pedir, fechar, emails };
}

export type Api = Awaited<ReturnType<typeof subirApi>>;

// Tira da lista o e-mail do código, porque outros testes contam os e-mails, e devolve o código
export function codigoDoEmail(api: Api, para: string): string {
  const i = api.emails.map((e) => e.para === para && e.assunto.includes("código")).lastIndexOf(true);
  assert.ok(i >= 0, `nenhum código enviado para ${para}`);
  return api.emails.splice(i, 1)[0]!.texto.match(/\b\d{6}\b/)![0];
}

// Login completo: se a API pedir o código, responde com o que chegou por e-mail
export async function entrar(api: Api, email: string, senha = SENHA, lembrar = false) {
  const r = await api.pedir("/api/auth/login", { metodo: "POST", corpo: { email, senha } });
  if (r.corpo?.data?.etapa !== "CODIGO") return r;
  const corpo = { desafio: r.corpo.data.desafio, codigo: codigoDoEmail(api, email), lembrar };
  return api.pedir("/api/auth/login/codigo", { metodo: "POST", corpo });
}

// Cria o usuário do perfil e faz o login
export async function logar(api: Api, perfil: Perfil = "ADMIN") {
  const usuario = await criarUsuario(perfil);
  const r = await entrar(api, usuario.email);
  assert.equal(r.status, 200);
  return { ...usuario, token: r.corpo.data.accessToken as string, cookie: r.cookie };
}

export const PERFIS = ["ADMIN", "RH", "FINANCEIRO", "GESTOR", "FUNCIONARIO"] as const;

// Dados válidos; cada teste troca só o que interessa
export const dadosCargo = (troca: object = {}) => ({
  nome: "Analista",
  salarioReferencia: 3500,
  cargaHorariaSemanal: 40,
  ...troca,
});

export const dadosColaborador = (cargoId: number, troca: object = {}) => ({
  nome: "Ana Souza",
  cpf: "52998224725",
  dataAdmissao: "2026-03-01",
  tipoContrato: "CLT",
  salario: 3000,
  cargoId,
  ...troca,
});

export const ESTAGIO = { tipoContrato: "ESTAGIO", dataFim: "2027-03-01" };

// POST que precisa dar certo: serve para preparar os testes
export async function criar(api: Api, token: string, caminho: string, corpo: unknown) {
  const r = await api.pedir(caminho, { metodo: "POST", token, corpo });
  assert.equal(r.status, 201, r.corpo?.error);
  return r.corpo.data;
}

export const mudarStatus = (api: Api, token: string, id: number, ativo: unknown) =>
  api.pedir(`/api/colaboradores/${id}/status`, { metodo: "PATCH", token, corpo: { ativo } });

// Só os registros de uma entidade: o login também é auditado
export async function auditoriaDe(entidade: "Ausencia" | "Cargo" | "Colaborador" | "Exame" | "Falta" | "Feriado" | "Horario" | "Marcacao" | "AjusteHoras" | "Evento" | "Usuario" | "Anexo" | "TipoVale" | "ValeColaborador" | "FechamentoVale" | "Solicitacao") {
  await aguardarTarefas(); // a falha de login é gravada depois da resposta
  const { rows } = await pool.query(
    `SELECT "usuarioId", acao, "entidadeId", detalhes FROM "LogAuditoria" WHERE entidade = $1 ORDER BY id`,
    [entidade],
  );
  return rows;
}

// O envio pode acontecer depois da resposta: espera o e-mail de número "n" e tira o token do link
export async function tokenDoEmail(api: Api, n = 1): Promise<string> {
  for (let i = 0; i < 100 && api.emails.length < n; i++) await esperar(20);
  return api.emails[n - 1]!.texto.match(/#token=([\w-]+)/)![1]!;
}
