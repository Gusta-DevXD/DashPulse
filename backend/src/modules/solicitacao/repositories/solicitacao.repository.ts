import type { PoolClient } from "pg";
import type { ArquivoConferido } from "../../../shared/arquivos/conferir-arquivo.js";
import { excluirAnexos, gravarAnexo, lerAnexo } from "../../../shared/database/anexos.js";
import { conferirAusencia, lancarAusencia } from "../../../shared/database/ausencias.js";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { justificarFaltas, retirarFaltas, travarFaltas } from "../../../shared/database/faltas.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import { diasDeFalta, type Lancamento } from "../../../shared/regras/atestados.js";
import type { Jornada } from "../../../shared/regras/horas.js";
import type { ArquivoAnexo } from "../../anexo/interfaces/anexo.interfaces.js";
import type { AtestadoInput, PedidoInput, RespostaInput, TipoSolicitacao } from "../dto/solicitacao.dto.js";
import type {
  ISolicitacaoRepository, Solicitacao, StatusSolicitacao, ValidarAtestado, ValidarCancelamento, ValidarDownload, ValidarPedido, ValidarResposta,
} from "../interfaces/solicitacao.interfaces.js";

const MOTIVO_DO_ATESTADO = "Atestado médico"; // sem diagnóstico: só ADMIN, RH e a própria pessoa leem

// As datas saem como texto, lidas em UTC, como nos outros módulos
const DIA = (coluna: string) => `to_char(${coluna} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;

// As férias e as faltas injustificadas vêm prontas em JSON, para o cálculo do saldo.
// "noPeriodo" é o que já existe nas datas do atestado aberto, para os avisos ao RH
const SELECT = `
  SELECT s.id, s.tipo, s.lancamento, s."colaboradorId", c.nome AS "colaboradorNome", c.ativo AS "colaboradorAtivo", c."usuarioId" AS "donoId",
         ${DIA("s.inicio")} AS inicio, ${DIA("s.fim")} AS fim, s.observacao, s.status, s."criadaEm",
         COALESCE(rc.nome, r.email) AS "respondidaPor", s."respondidaEm", s."motivoRecusa",
         s."respondidaEm" IS NOT NULL AND s."vistaEm" IS NULL AS nova,
         ${DIA('c."dataAdmissao"')} AS admissao, c."tipoContrato",
         COALESCE((
           SELECT json_agg(json_build_object('inicio', ${DIA("a.inicio")}, 'fim', ${DIA("a.fim")}))
           FROM "Ausencia" a WHERE a."colaboradorId" = c.id AND a.tipo = 'FERIAS'
         ), '[]') AS ferias,
         COALESCE((
           SELECT json_agg(${DIA("f.data")}) FROM "Falta" f WHERE f."colaboradorId" = c.id AND NOT f.justificada
         ), '[]') AS faltas,
         (
           SELECT json_build_object('nome', x."nomeArquivo", 'tamanho', x.tamanho)
           FROM "Anexo" x WHERE x."solicitacaoId" = s.id LIMIT 1
         ) AS arquivo,
         CASE WHEN s.tipo = 'ATESTADO' AND s.status = 'ABERTA' THEN json_build_object(
           'faltas', (SELECT count(*) FROM "Falta" f WHERE f."colaboradorId" = c.id AND f.data BETWEEN s.inicio AND s.fim),
           'diasComPonto', (SELECT count(DISTINCT m.data) FROM "Marcacao" m WHERE m."colaboradorId" = c.id AND m.data BETWEEN s.inicio AND s.fim),
           'ausencia', EXISTS (SELECT 1 FROM "Ausencia" a WHERE a."colaboradorId" = c.id AND a.inicio <= s.fim AND a.fim >= s.inicio)
         ) END AS "noPeriodo"
  FROM "Solicitacao" s
  JOIN "Colaborador" c ON c.id = s."colaboradorId"
  LEFT JOIN "Usuario" r ON r.id = s."respondidaPorId"
  LEFT JOIN "Colaborador" rc ON rc."usuarioId" = r.id`;

// Busca uma solicitação pela conexão da transação
async function buscar(client: PoolClient, id: number): Promise<Solicitacao | null> {
  const { rows } = await client.query<Solicitacao>(`${SELECT} WHERE s.id = $1`, [id]);
  return rows[0] ?? null;
}

// Trava a solicitação até o fim da transação: duas respostas ao mesmo tempo esperam uma pela outra
async function travar(client: PoolClient, id: number): Promise<Solicitacao | null> {
  const { rows } = await client.query(`SELECT 1 FROM "Solicitacao" WHERE id = $1 FOR NO KEY UPDATE`, [id]);
  return rows.length > 0 ? buscar(client, id) : null;
}

interface LinhaColaborador {
  id: number;
  ativo: boolean;
  tipoContrato: "CLT" | "ESTAGIO";
  admissao: string;
}

// O colaborador sai do login e fica travado: dois pedidos ao mesmo tempo esperam um pelo outro
async function travarColaborador(client: PoolClient, usuarioId: number): Promise<LinhaColaborador | null> {
  const { rows } = await client.query<LinhaColaborador>(
    `SELECT id, ativo, "tipoContrato", ${DIA('"dataAdmissao"')} AS admissao FROM "Colaborador" WHERE "usuarioId" = $1 FOR NO KEY UPDATE`,
    [usuarioId],
  );
  return rows[0] ?? null;
}

// Há outro pedido aberto nessas datas? Só do mesmo tipo: um atestado não impede de pedir férias
async function temOutroAberto(client: PoolClient, colaboradorId: number, tipo: TipoSolicitacao, inicio: string, fim: string): Promise<boolean> {
  const { rows } = await client.query(
    `SELECT 1 FROM "Solicitacao"
     WHERE "colaboradorId" = $1 AND tipo = $2 AND status = 'ABERTA'
       AND inicio <= $4::timestamp AT TIME ZONE 'UTC' AND fim >= $3::timestamp AT TIME ZONE 'UTC'
     LIMIT 1`,
    [colaboradorId, tipo, inicio, fim],
  );
  return rows.length > 0;
}

// Os dias do atestado que viram falta, pelo horário da pessoa e pelos feriados
async function calcularDiasDeFalta(client: PoolClient, { colaboradorId, inicio, fim }: Solicitacao): Promise<string[]> {
  const horario = await client.query<{ jornada: Jornada }>(
    `SELECT ARRAY[h.domingo, h.segunda, h.terca, h.quarta, h.quinta, h.sexta, h.sabado] AS jornada
     FROM "Colaborador" c JOIN "Horario" h ON h.id = c."horarioId" WHERE c.id = $1`,
    [colaboradorId],
  );
  const feriados = await client.query<{ data: string }>(
    `SELECT ${DIA("data")} AS data FROM "Feriado"
     WHERE data >= $1::timestamp AT TIME ZONE 'UTC' AND data <= $2::timestamp AT TIME ZONE 'UTC'`,
    [inicio, fim],
  );
  return diasDeFalta(inicio, fim, horario.rows[0]?.jornada ?? null, feriados.rows.map((f) => f.data));
}

// Os valores vão sempre em $1, $2..., nunca colados no SQL
export class SolicitacaoRepository implements ISolicitacaoRepository {
  async listar(status: StatusSolicitacao | null): Promise<Solicitacao[]> {
    // As abertas primeiro, da que começa antes; depois, as encerradas mais recentes
    const { rows } = await pool.query<Solicitacao>(
      `${SELECT}
       WHERE $1::text IS NULL OR s.status = $1
       ORDER BY s.status <> 'ABERTA', CASE WHEN s.status = 'ABERTA' THEN s.inicio END, s."criadaEm" DESC, s.id DESC`,
      [status],
    );
    return rows;
  }

  async listarDoUsuario(usuarioId: number): Promise<Solicitacao[] | null> {
    const colaborador = await pool.query(`SELECT 1 FROM "Colaborador" WHERE "usuarioId" = $1`, [usuarioId]);
    if (colaborador.rows.length === 0) return null;
    const { rows } = await pool.query<Solicitacao>(
      `${SELECT} WHERE c."usuarioId" = $1 ORDER BY s."criadaEm" DESC, s.id DESC`,
      [usuarioId],
    );
    return rows;
  }

  async criar(dados: PedidoInput, usuarioId: number, validar: ValidarPedido): Promise<Solicitacao | null> {
    return emTransacao(async (client) => {
      const colaborador = await travarColaborador(client, usuarioId);
      if (!colaborador) return null;
      const { id: colaboradorId, ativo, tipoContrato } = colaborador;

      const outroPedido = await temOutroAberto(client, colaboradorId, "FERIAS", dados.inicio, dados.fim);
      const periodo = await conferirAusencia(client, { colaboradorId, inicio: dados.inicio, fim: dados.fim }, null);
      validar({ ...periodo, ativo, tipoContrato, outroPedido });

      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "Solicitacao" ("colaboradorId", inicio, fim, observacao)
         VALUES ($1, $2::timestamp AT TIME ZONE 'UTC', $3::timestamp AT TIME ZONE 'UTC', $4) RETURNING id`,
        [colaboradorId, dados.inicio, dados.fim, dados.observacao],
      );
      const id = rows[0]!.id; // o INSERT que não falha sempre devolve a linha
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Solicitacao", entidadeId: id });
      return buscar(client, id);
    });
  }

  // O pedido e o arquivo entram juntos: não sobra um sem o outro
  async criarAtestado(
    { inicio, fim }: AtestadoInput, arquivo: ArquivoConferido, usuarioId: number, validar: ValidarAtestado,
  ): Promise<Solicitacao | null> {
    return emTransacao(async (client) => {
      const colaborador = await travarColaborador(client, usuarioId);
      if (!colaborador) return null;
      const { id: colaboradorId, ativo, admissao } = colaborador;

      const recentes = await client.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM "Solicitacao"
         WHERE "colaboradorId" = $1 AND tipo = 'ATESTADO' AND "criadaEm" > now() - interval '24 hours'`,
        [colaboradorId],
      );
      const outroPedido = await temOutroAberto(client, colaboradorId, "ATESTADO", inicio, fim);
      validar({ ativo, admissao, outroPedido, enviosRecentes: recentes.rows[0]!.total });

      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "Solicitacao" ("colaboradorId", tipo, inicio, fim)
         VALUES ($1, 'ATESTADO', $2::timestamp AT TIME ZONE 'UTC', $3::timestamp AT TIME ZONE 'UTC') RETURNING id`,
        [colaboradorId, inicio, fim],
      );
      const id = rows[0]!.id; // o INSERT que não falha sempre devolve a linha
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Solicitacao", entidadeId: id });
      await gravarAnexo(client, { colaboradorId, solicitacaoId: id }, { tipo: "ATESTADO", ...arquivo }, usuarioId);
      return buscar(client, id);
    });
  }

  // Confere quem pede antes de ler o arquivo: a recusa não vira registro de download
  async baixarArquivo(id: number, usuarioId: number, validar: ValidarDownload): Promise<ArquivoAnexo | null> {
    const { rows } = await pool.query<{ anexoId: number; donoId: number | null }>(
      `SELECT x.id AS "anexoId", c."usuarioId" AS "donoId"
       FROM "Anexo" x JOIN "Colaborador" c ON c.id = x."colaboradorId" WHERE x."solicitacaoId" = $1`,
      [id],
    );
    if (!rows[0]) return null;
    validar(rows[0].donoId);
    return lerAnexo(rows[0].anexoId, usuarioId);
  }

  async cancelar(id: number, usuarioId: number, validar: ValidarCancelamento): Promise<Solicitacao | null> {
    return emTransacao(async (client) => {
      const solicitacao = await travar(client, id);
      if (!solicitacao) return null;

      validar(solicitacao);
      await client.query(`UPDATE "Solicitacao" SET status = 'CANCELADA' WHERE id = $1`, [id]);
      await excluirAnexos(client, "solicitacaoId", id, usuarioId); // o atestado sai da tela e fica em AnexoExcluido
      await registrarAuditoria(client, { usuarioId, acao: "CANCELAR", entidade: "Solicitacao", entidadeId: id });
      return buscar(client, id);
    });
  }

  // Aprovar lança as férias, as faltas ou o afastamento na mesma transação: ou tudo é salvo, ou nada
  async responder(id: number, resposta: RespostaInput, usuarioId: number, validar: ValidarResposta): Promise<Solicitacao | null> {
    return emTransacao(async (client) => {
      const solicitacao = await travar(client, id);
      if (!solicitacao) return null;

      const { tipo, colaboradorId, inicio, fim } = solicitacao;
      const atestado = tipo === "ATESTADO";
      let dias: string[] = [];
      if (resposta.aprovada) {
        if (atestado) {
          await travarFaltas(client, solicitacao); // antes do colaborador, na ordem da edição de uma falta
          dias = await calcularDiasDeFalta(client, solicitacao);
        }
        const periodo = await conferirAusencia(client, { colaboradorId, inicio, fim }, null);
        validar(solicitacao, { ...periodo, diasDeFalta: dias.length });
      } else validar(solicitacao, null);

      const lancamento = resposta.aprovada && atestado ? resposta.lancamento! : null; // o validar já exigiu
      if (resposta.aprovada) await this.lancar(client, solicitacao, lancamento, dias, usuarioId);
      await client.query(
        `UPDATE "Solicitacao"
         SET status = $2, "motivoRecusa" = $3, "respondidaPorId" = $4, "respondidaEm" = now(), lancamento = $5 WHERE id = $1`,
        [id, resposta.aprovada ? "APROVADA" : "RECUSADA", resposta.aprovada ? null : resposta.motivo, usuarioId, lancamento],
      );
      await registrarAuditoria(client, {
        usuarioId, acao: resposta.aprovada ? "APROVAR" : "RECUSAR", entidade: "Solicitacao", entidadeId: id,
      });
      return buscar(client, id);
    });
  }

  // lancamento null: são férias
  private async lancar(
    client: PoolClient, solicitacao: Solicitacao, lancamento: Lancamento | null, dias: string[], usuarioId: number,
  ): Promise<void> {
    const { id, colaboradorId, inicio, fim } = solicitacao;
    const periodo = { colaboradorId, inicio, fim };
    const detalhes = { origem: "solicitacao", solicitacaoId: id };
    if (lancamento === "FALTAS") return justificarFaltas(client, periodo, dias, MOTIVO_DO_ATESTADO, usuarioId, detalhes);

    if (lancamento === "AFASTAMENTO") await retirarFaltas(client, periodo, usuarioId, detalhes);
    const ausencia = lancamento
      ? { tipo: "AFASTAMENTO" as const, motivo: MOTIVO_DO_ATESTADO }
      : { tipo: "FERIAS" as const, motivo: null };
    await lancarAusencia(client, { ...periodo, ...ausencia }, usuarioId, detalhes);
  }

  // Não vai para a auditoria: ver a resposta não altera o pedido
  async marcarVistas(usuarioId: number): Promise<void> {
    await pool.query(
      `UPDATE "Solicitacao" s SET "vistaEm" = now() FROM "Colaborador" c
       WHERE c.id = s."colaboradorId" AND c."usuarioId" = $1 AND s."respondidaEm" IS NOT NULL AND s."vistaEm" IS NULL`,
      [usuarioId],
    );
  }
}
