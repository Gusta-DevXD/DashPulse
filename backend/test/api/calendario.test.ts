import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { pool } from "../../src/shared/database/pool.js";
import { criar, dadosCargo, dadosColaborador, limparBanco, logar, mudarStatus, PERFIS, subirApi, type Api } from "./ajuda.js";

type Logado = Awaited<ReturnType<typeof logar>>;
let api: Api;
let usuarios: Record<(typeof PERFIS)[number], Logado>;

// Grava direto no banco: o teste é do calendário, não das regras de férias e exames
const ausencia = (colaboradorId: number, tipo: string, inicio: string, fim: string, motivo: string | null = null) =>
  pool.query(
    `INSERT INTO "Ausencia" ("colaboradorId", tipo, inicio, fim, motivo)
     VALUES ($1, $2, $3::timestamp AT TIME ZONE 'UTC', $4::timestamp AT TIME ZONE 'UTC', $5)`,
    [colaboradorId, tipo, inicio, fim, motivo],
  );
const exame = (colaboradorId: number, realizacao: string, vencimento: string) =>
  pool.query(
    `INSERT INTO "Exame" ("colaboradorId", tipo, "dataRealizacao", "dataVencimento")
     VALUES ($1, 'PERIODICO', $2::timestamp AT TIME ZONE 'UTC', $3::timestamp AT TIME ZONE 'UTC')`,
    [colaboradorId, realizacao, vencimento],
  );
const feriado = (data: string, nome: string) =>
  pool.query(`INSERT INTO "Feriado" (data, nome) VALUES ($1::timestamp AT TIME ZONE 'UTC', $2)`, [data, nome]);

beforeEach(async () => {
  await limparBanco();
  api = await subirApi();
  usuarios = {} as typeof usuarios;
  for (const perfil of PERFIS) usuarios[perfil] = await logar(api, perfil);
  const { token } = usuarios.ADMIN;

  const cargo = await criar(api, token, "/api/cargos", dadosCargo());
  const novo = (nome: string, cpf: string) => criar(api, token, "/api/colaboradores", dadosColaborador(cargo.id, { nome, cpf }));
  const ana = await novo("Ana Souza", "52998224725");
  const bruno = await novo("Bruno Lima", "11144477735");
  const carla = await novo("Carla Dias", "39053344705");
  assert.equal((await mudarStatus(api, token, carla.id, false)).status, 200);

  await ausencia(bruno.id, "FERIAS", "2026-11-20", "2026-12-09"); // começa em novembro
  await ausencia(ana.id, "AFASTAMENTO", "2026-12-14", "2026-12-16", "Cirurgia");
  await ausencia(ana.id, "FERIAS", "2027-01-05", "2027-01-15"); // outro mês
  await ausencia(carla.id, "FERIAS", "2026-12-01", "2026-12-05"); // colaboradora inativa
  await exame(ana.id, "2025-12-20", "2026-12-20"); // o mais recente: este vale
  await exame(ana.id, "2024-12-01", "2026-12-03"); // mais antigo: já foi refeito
  await exame(bruno.id, "2026-02-01", "2027-02-01"); // outro mês
  await feriado("2026-12-25", "Natal");
  await feriado("2027-01-01", "Ano-novo");

  const reuniao = (titulo: string, data: string, participantes: number[]) =>
    criar(api, token, "/api/eventos", { titulo, data, horaInicio: "09:00", horaFim: "10:00", participantes });
  await reuniao("Com o funcionário", "2026-12-10", [usuarios.FUNCIONARIO.id]);
  await reuniao("Diretoria", "2026-12-11", [usuarios.RH.id]);
  await reuniao("Janeiro", "2027-01-08", [usuarios.FUNCIONARIO.id]);
});
afterEach(() => api.fechar());
after(() => pool.end());

const calendario = (token: string, mes = "2026-12") => api.pedir(`/api/calendario?mes=${mes}`, { token });

describe("calendário", () => {
  it("exige token", async () => {
    assert.equal((await api.pedir("/api/calendario")).status, 401);
  });

  it("cada perfil recebe só o que pode ver no mês", async () => {
    const FERIAS = ["FERIAS", "Bruno Lima"];
    const REUNIAO = ["REUNIAO", "Com o funcionário"];
    const DIRETORIA = ["REUNIAO", "Diretoria"];
    const AFASTAMENTO = ["AFASTAMENTO", "Ana Souza"];
    const EXAME = ["EXAME", "Ana Souza"];
    const NATAL = ["FERIADO", "Natal"];
    const tudo = [FERIAS, REUNIAO, DIRETORIA, AFASTAMENTO, EXAME, NATAL];
    const esperado = {
      ADMIN: tudo,
      RH: tudo,
      GESTOR: [FERIAS, REUNIAO, DIRETORIA, AFASTAMENTO, NATAL],
      FINANCEIRO: [FERIAS, AFASTAMENTO, NATAL], // não foi convidado a nenhuma reunião
      FUNCIONARIO: [FERIAS, REUNIAO, NATAL], // só a reunião em que é convidado
    };

    for (const perfil of PERFIS) {
      const r = await calendario(usuarios[perfil].token);
      assert.equal(r.status, 200, perfil);
      const itens = r.corpo.data as { tipo: string; titulo: string; colaboradorNome?: string }[];
      assert.deepEqual(itens.map((i) => [i.tipo, i.colaboradorNome ?? i.titulo]), esperado[perfil], perfil);
    }
  });

  it("o motivo da ausência só sai para ADMIN e RH", async () => {
    for (const perfil of PERFIS) {
      const itens = (await calendario(usuarios[perfil].token)).corpo.data as Record<string, unknown>[];
      const afastamento = itens.find((i) => i.tipo === "AFASTAMENTO");
      if (perfil === "ADMIN" || perfil === "RH") assert.equal(afastamento!.motivo, "Cirurgia", perfil);
      else assert.equal(itens.some((i) => "motivo" in i), false, perfil);
    }
  });

  it("devolve as datas completas da ausência e os dados da reunião", async () => {
    const itens = (await calendario(usuarios.GESTOR.token)).corpo.data as Record<string, unknown>[];
    const ferias = itens.find((i) => i.tipo === "FERIAS")!;
    assert.deepEqual([ferias.inicio, ferias.fim, ferias.titulo], ["2026-11-20", "2026-12-09", "Férias"]);
    const reuniao = itens.find((i) => i.titulo === "Com o funcionário")!;
    assert.deepEqual(
      [reuniao.inicio, reuniao.horaInicio, reuniao.horaFim, reuniao.local, typeof reuniao.eventoId],
      ["2026-12-10", "09:00", "10:00", null, "number"],
    );
  });

  it("outro mês traz os itens dele", async () => {
    const itens = (await calendario(usuarios.FUNCIONARIO.token, "2027-01")).corpo.data as { tipo: string; titulo: string }[];
    assert.deepEqual(itens.map((i) => [i.tipo, i.titulo]), [["FERIADO", "Ano-novo"], ["FERIAS", "Férias"], ["REUNIAO", "Janeiro"]]);
  });

  it("mês fora do formato responde 400", async () => {
    const r = await calendario(usuarios.ADMIN.token, "2026-13");
    assert.equal(r.status, 400);
    assert.equal(r.corpo.error, "Informe o mês no formato AAAA-MM, a partir de 1900.");
  });
});
