import type { PoolClient } from "pg";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import { autorContinuaAdmin, mudarStatusDoUsuario } from "../../../shared/database/usuarios.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import type { ColaboradorInput, FiltroColaborador } from "../dto/colaborador.dto.js";
import type {
  AvaliarImportacao,
  Colaborador,
  ConferirAcesso,
  ConferirSalario,
  IColaboradorRepository,
  ValidarCargo,
} from "../interfaces/colaborador.interfaces.js";

// Colunas devolvidas em todas as consultas. As datas saem como texto, lidas em UTC,
// para o dia não mudar conforme o fuso da máquina
const COLUNAS = `id, nome, cpf, email, telefone,
  to_char("dataAdmissao" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "dataAdmissao",
  "tipoContrato", salario,
  to_char("dataFim" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "dataFim",
  ativo, "cargoId"`;

// Lê a carga horária do cargo e trava a linha até o fim da transação (FOR SHARE):
// ninguém muda o cargo entre a checagem e a gravação
async function lerCargaHoraria(client: PoolClient, cargoId: number): Promise<number | null> {
  const { rows } = await client.query<{ cargaHorariaSemanal: number }>(
    `SELECT "cargaHorariaSemanal" FROM "Cargo" WHERE id = $1 FOR SHARE`,
    [cargoId],
  );
  return rows[0]?.cargaHorariaSemanal ?? null;
}

// O login que a desativação vai bloquear: o do usuário ligado e ainda ativo. null: não há.
// Trava os ADMINs e o colaborador até o fim da transação
async function lerAcesso(client: PoolClient, colaboradorId: number, autorId: number) {
  const autorEhAdmin = await autorContinuaAdmin(client, autorId);
  const { rows } = await client.query<{ usuarioId: number; perfil: Perfil }>(
    `SELECT u.id AS "usuarioId", u.perfil FROM "Colaborador" c JOIN "Usuario" u ON u.id = c."usuarioId"
      WHERE c.id = $1 AND u.ativo FOR NO KEY UPDATE OF c`,
    [colaboradorId],
  );
  const dono = rows[0];
  return dono ? { ...dono, proprio: dono.usuarioId === autorId, autorEhAdmin } : null;
}

// Trava o colaborador e lê como ele está, para a auditoria. "proprio": é o cadastro de quem edita.
// NO KEY UPDATE: não bloqueia a conferência da chave estrangeira feita ao
// excluir um cargo, o que causaria deadlock
async function lerParaEditar(client: PoolClient, id: number, autorId: number) {
  const { rows } = await client.query<Colaborador & { proprio: boolean }>(
    `SELECT ${COLUNAS}, COALESCE("usuarioId" = $2, false) AS proprio FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
    [id, autorId],
  );
  if (!rows[0]) return null;
  const { proprio, ...anterior } = rows[0];
  return { proprio, anterior };
}

// Filtro não informado vira null, e a condição dele é ignorada.
// O strpos procura o trecho sem tratar % e _ como curinga
const FILTRO = `WHERE ($1::text IS NULL OR strpos(lower(nome), lower($1)) > 0)
  AND ($2::boolean IS NULL OR ativo = $2)`;

// Os valores na ordem de $1 a $9, usada no INSERT e no UPDATE
function valores(dados: ColaboradorInput) {
  return [
    dados.nome, dados.cpf, dados.email, dados.telefone, dados.dataAdmissao,
    dados.tipoContrato, dados.salario, dados.dataFim, dados.cargoId,
  ];
}

// Grava um colaborador e o registro na auditoria, dentro da transação de quem chama
async function inserir(
  client: PoolClient,
  dados: ColaboradorInput,
  usuarioId: number,
  extra: { detalhes?: Record<string, unknown> } = {},
): Promise<Colaborador> {
  const { rows } = await client.query<Colaborador>(
    `INSERT INTO "Colaborador"
       (nome, cpf, email, telefone, "dataAdmissao", "tipoContrato", salario, "dataFim", "cargoId")
     VALUES ($1, $2, $3, $4, $5::timestamp AT TIME ZONE 'UTC', $6, $7, $8::timestamp AT TIME ZONE 'UTC', $9)
     RETURNING ${COLUNAS}`,
    valores(dados),
  );
  const colaborador = rows[0]!; // o INSERT que não falha sempre devolve a linha

  await registrarAuditoria(client, {
    usuarioId, acao: "CRIAR", entidade: "Colaborador", entidadeId: colaborador.id, ...extra,
  });
  return colaborador;
}

// Erros do banco (CPF repetido) sobem para o service tratar
export class ColaboradorRepository implements IColaboradorRepository {
  // Devolve uma página e o total. Contar à parte dá o total mesmo numa página vazia
  async listar(filtro: FiltroColaborador): Promise<{ itens: Colaborador[]; total: number }> {
    const parametros = [filtro.nome ?? null, filtro.ativo ?? null];
    const [itens, contagem] = await Promise.all([
      pool.query<Colaborador>(
        `SELECT ${COLUNAS} FROM "Colaborador" ${FILTRO}
         ORDER BY nome, id LIMIT $3 OFFSET $4`,
        [...parametros, filtro.porPagina, (filtro.pagina - 1) * filtro.porPagina],
      ),
      pool.query<{ total: number }>(`SELECT count(*)::int AS total FROM "Colaborador" ${FILTRO}`, parametros),
    ]);
    return { itens: itens.rows, total: contagem.rows[0]!.total };
  }

  async buscarPorId(id: number): Promise<Colaborador | null> {
    const { rows } = await pool.query<Colaborador>(`SELECT ${COLUNAS} FROM "Colaborador" WHERE id = $1`, [id]);
    return rows[0] ?? null;
  }

  async criar(dados: ColaboradorInput, usuarioId: number, validarCargo: ValidarCargo): Promise<Colaborador> {
    return emTransacao(async (client) => {
      const carga = await lerCargaHoraria(client, dados.cargoId);
      validarCargo(carga, { tipoContrato: dados.tipoContrato, ativo: true }); // todo cadastro nasce ativo
      return inserir(client, dados, usuarioId);
    });
  }

  // Grava a lista inteira numa transação: se uma pessoa falhar, nenhuma entra
  async importar(lista: ColaboradorInput[], usuarioId: number, avaliar: AvaliarImportacao): Promise<number> {
    return emTransacao(async (client) => {
      // Trava os cargos sempre na mesma ordem, para duas importações não se bloquearem
      const cargos = await client.query<{ id: number; cargaHorariaSemanal: number }>(
        `SELECT id, "cargaHorariaSemanal" FROM "Cargo" WHERE id = ANY($1) ORDER BY id FOR SHARE`,
        [lista.map((pessoa) => pessoa.cargoId)],
      );
      const cadastrados = await client.query<{ cpf: string }>(
        `SELECT cpf FROM "Colaborador" WHERE cpf = ANY($1)`,
        [lista.map((pessoa) => pessoa.cpf)],
      );

      const cargas = new Map(cargos.rows.map((c) => [c.id, c.cargaHorariaSemanal]));
      if (!avaliar(cargas, new Set(cadastrados.rows.map((c) => c.cpf)))) return 0;

      for (const pessoa of lista) await inserir(client, pessoa, usuarioId, { detalhes: { origem: "importacao" } });
      return lista.length;
    });
  }

  async editar(
    id: number,
    dados: ColaboradorInput,
    usuarioId: number,
    validarCargo: ValidarCargo,
    conferirSalario: ConferirSalario,
  ): Promise<Colaborador | null> {
    return emTransacao(async (client) => {
      // Primeiro vê se existe, para responder 404 antes de reclamar do cargo
      const atual = await lerParaEditar(client, id, usuarioId);
      if (!atual) return null;
      const { proprio, anterior } = atual;
      conferirSalario({ proprio, anterior: anterior.salario, novo: dados.salario });

      const carga = await lerCargaHoraria(client, dados.cargoId);
      validarCargo(carga, { tipoContrato: dados.tipoContrato, ativo: anterior.ativo });

      const { rows } = await client.query<Colaborador>(
        `UPDATE "Colaborador"
         SET nome = $1, cpf = $2, email = $3, telefone = $4,
             "dataAdmissao" = $5::timestamp AT TIME ZONE 'UTC', "tipoContrato" = $6, salario = $7,
             "dataFim" = $8::timestamp AT TIME ZONE 'UTC', "cargoId" = $9
         WHERE id = $10 RETURNING ${COLUNAS}`,
        [...valores(dados), id],
      );

      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "Colaborador", entidadeId: id, detalhes: { anterior } });
      return rows[0]!; // a linha está travada, então o UPDATE sempre a encontra
    });
  }

  async alterarSalario(id: number, salario: number, usuarioId: number, conferirSalario: ConferirSalario): Promise<Colaborador | null> {
    return emTransacao(async (client) => {
      const atual = await lerParaEditar(client, id, usuarioId);
      if (!atual) return null;
      const { proprio, anterior } = atual;
      conferirSalario({ proprio, anterior: anterior.salario, novo: salario });

      const { rows } = await client.query<Colaborador>(
        `UPDATE "Colaborador" SET salario = $1 WHERE id = $2 RETURNING ${COLUNAS}`,
        [salario, id],
      );
      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "Colaborador", entidadeId: id, detalhes: { anterior } });
      return rows[0]!; // a linha está travada, então o UPDATE sempre a encontra
    });
  }

  async alterarStatus(
    id: number,
    ativo: boolean,
    usuarioId: number,
    validarCargo: ValidarCargo,
    conferirAcesso: ConferirAcesso,
  ): Promise<Colaborador | null> {
    return emTransacao(async (client) => {
      // Quem é desligado perde o acesso. Lido antes de gravar, para travar na mesma ordem
      // da gestão de usuários (os ADMINs e depois o colaborador)
      const acesso = ativo ? null : await lerAcesso(client, id, usuarioId);
      if (acesso) conferirAcesso(acesso);

      // Ao reativar, o cargo pode ter passado do limite enquanto a pessoa estava fora
      if (ativo) {
        const atual = await client.query<Pick<Colaborador, "tipoContrato" | "cargoId">>(
          `SELECT "tipoContrato", "cargoId" FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
          [id],
        );
        const pessoa = atual.rows[0];
        if (!pessoa) return null;

        const carga = await lerCargaHoraria(client, pessoa.cargoId);
        validarCargo(carga, { tipoContrato: pessoa.tipoContrato, ativo });
      }

      const { rows } = await client.query<Colaborador>(
        `UPDATE "Colaborador" SET ativo = $1 WHERE id = $2 RETURNING ${COLUNAS}`,
        [ativo, id],
      );
      const colaborador = rows[0];
      if (!colaborador) return null; // não existe: nada a registrar

      const acao = ativo ? "ATIVAR" : "DESATIVAR";
      await registrarAuditoria(client, { usuarioId, acao, entidade: "Colaborador", entidadeId: id });
      // Reativar não devolve o acesso: quem decide isso é o ADMIN, em Usuários
      if (acesso) await mudarStatusDoUsuario(client, acesso.usuarioId, false, usuarioId, { origem: "colaborador", colaboradorId: id });
      return colaborador;
    });
  }
}
