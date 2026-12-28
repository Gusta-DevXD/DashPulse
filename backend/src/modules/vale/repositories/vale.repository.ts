import type { PoolClient } from "pg";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { EdicaoVale, NovoVale } from "../dto/vale.dto.js";
import type { ConferenciaVale, IValeRepository, Vale, ValidarExclusao, ValidarVale } from "../interfaces/vale.interfaces.js";

// As datas saem como texto, lidas em UTC, como nos outros módulos
const SELECT = `
  SELECT v.id, v."colaboradorId", v."tipoId", t.nome AS "tipoNome", t.base, v.valor,
         to_char(v.inicio AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS inicio,
         to_char(v.fim AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS fim,
         EXISTS (SELECT 1 FROM "ItemVale" i WHERE i."valeId" = v.id) AS fechado
  FROM "ValeColaborador" v JOIN "TipoVale" t ON t.id = v."tipoId"`;

async function buscar(client: PoolClient, id: number): Promise<Vale | null> {
  const { rows } = await client.query<Vale>(`${SELECT} WHERE v.id = $1`, [id]);
  return rows[0] ?? null;
}

// Trava o colaborador. "proprio": é o cadastro de quem está gravando
async function lerColaborador(client: PoolClient, id: number, autorId: number) {
  const { rows } = await client.query<{ admissao: string; proprio: boolean }>(
    `SELECT to_char("dataAdmissao" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS admissao, COALESCE("usuarioId" = $2, false) AS proprio
     FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
    [id, autorId],
  );
  return rows[0] ?? { admissao: null, proprio: false };
}

// Trava o colaborador e o tipo e confere tudo antes de gravar. Duas gravações para a mesma
// pessoa esperam uma pela outra. "anterior" é o próprio vale, na edição
async function conferir(client: PoolClient, dados: NovoVale, autorId: number, anterior: Vale | null): Promise<ConferenciaVale> {
  const colaborador = await lerColaborador(client, dados.colaboradorId, autorId);
  // FOR SHARE: vários vales podem usar o tipo ao mesmo tempo, mas a edição do tipo espera
  const tipo = await client.query<{ ativo: boolean }>(`SELECT ativo FROM "TipoVale" WHERE id = $1 FOR SHARE`, [dados.tipoId]);

  // Dois períodos se sobrepõem quando cada um começa antes de o outro terminar.
  // Sem fim, o período vai até o infinito
  const outro = await client.query(
    `SELECT 1 FROM "ValeColaborador"
     WHERE "colaboradorId" = $1 AND "tipoId" = $2 AND id IS DISTINCT FROM $3::int
       AND inicio <= COALESCE($5::timestamp AT TIME ZONE 'UTC', 'infinity')
       AND COALESCE(fim, 'infinity') >= $4::timestamp AT TIME ZONE 'UTC'
     LIMIT 1`,
    [dados.colaboradorId, dados.tipoId, anterior?.id ?? null, dados.inicio, dados.fim],
  );
  return {
    ...colaborador,
    tipoAtivo: tipo.rows[0]?.ativo ?? null,
    sobrepoe: outro.rows.length > 0,
    anterior,
  };
}

// Os valores vão sempre em $1, $2..., nunca colados no SQL
export class ValeRepository implements IValeRepository {
  async listar(colaboradorId: number): Promise<Vale[]> {
    const { rows } = await pool.query<Vale>(
      `${SELECT} WHERE v."colaboradorId" = $1 ORDER BY v.inicio DESC, t.nome, v.id`,
      [colaboradorId],
    );
    return rows;
  }

  async criar(dados: NovoVale, usuarioId: number, validar: ValidarVale): Promise<Vale> {
    return emTransacao(async (client) => {
      validar(await conferir(client, dados, usuarioId, null));

      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO "ValeColaborador" ("colaboradorId", "tipoId", valor, inicio, fim)
         VALUES ($1, $2, $3, $4::timestamp AT TIME ZONE 'UTC', $5::timestamp AT TIME ZONE 'UTC') RETURNING id`,
        [dados.colaboradorId, dados.tipoId, dados.valor, dados.inicio, dados.fim],
      );
      const id = rows[0]!.id; // o INSERT que não falha sempre devolve a linha
      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "ValeColaborador", entidadeId: id });
      return (await buscar(client, id))!; // acabou de ser criado
    });
  }

  async editar(id: number, dados: EdicaoVale, usuarioId: number, validar: ValidarVale): Promise<Vale | null> {
    return emTransacao(async (client) => {
      // Trava antes de ler: o "fechado" precisa ser lido já com a linha presa
      await client.query(`SELECT 1 FROM "ValeColaborador" WHERE id = $1 FOR UPDATE`, [id]);
      const anterior = await buscar(client, id);
      if (!anterior) return null; // não existe: nada mudou, então nada a registrar

      const { colaboradorId, tipoId } = anterior; // não mudam na edição
      validar(await conferir(client, { ...dados, colaboradorId, tipoId }, usuarioId, anterior));

      await client.query(
        `UPDATE "ValeColaborador"
         SET valor = $1, inicio = $2::timestamp AT TIME ZONE 'UTC', fim = $3::timestamp AT TIME ZONE 'UTC'
         WHERE id = $4`,
        [dados.valor, dados.inicio, dados.fim, id],
      );
      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "ValeColaborador", entidadeId: id, detalhes: { anterior } });
      return (await buscar(client, id))!; // a linha está travada, então ainda existe
    });
  }

  // Um vale que já entrou num mês fechado é recusado pelo banco (chave estrangeira do ItemVale)
  async excluir(id: number, usuarioId: number, validar: ValidarExclusao): Promise<boolean> {
    return emTransacao(async (client) => {
      await client.query(`SELECT 1 FROM "ValeColaborador" WHERE id = $1 FOR UPDATE`, [id]);
      const anterior = await buscar(client, id);
      if (!anterior) return false;
      validar(await lerColaborador(client, anterior.colaboradorId, usuarioId));

      await client.query(`DELETE FROM "ValeColaborador" WHERE id = $1`, [id]);
      await registrarAuditoria(client, { usuarioId, acao: "EXCLUIR", entidade: "ValeColaborador", entidadeId: id, detalhes: { anterior } });
      return true;
    });
  }
}
