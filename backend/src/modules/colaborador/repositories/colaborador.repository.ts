import type { PoolClient } from "pg";
import { registrarAuditoria } from "../../../shared/database/auditoria.js";
import { pool } from "../../../shared/database/pool.js";
import { emTransacao } from "../../../shared/database/transacao.js";
import type { ColaboradorInput, FiltroColaborador } from "../dto/colaborador.dto.js";
import type { Colaborador, IColaboradorRepository, ValidarCargo } from "../interfaces/colaborador.interfaces.js";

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

// Os valores na ordem de $1 a $9, usada no INSERT e no UPDATE
function valores(dados: ColaboradorInput) {
  return [
    dados.nome, dados.cpf, dados.email, dados.telefone, dados.dataAdmissao,
    dados.tipoContrato, dados.salario, dados.dataFim, dados.cargoId,
  ];
}

// Erros do banco (CPF repetido) sobem para o service tratar
export class ColaboradorRepository implements IColaboradorRepository {
  // Filtro não informado vira null, e a condição dele é ignorada.
  // O strpos procura o trecho sem tratar % e _ como curinga
  async listar(filtro: FiltroColaborador): Promise<Colaborador[]> {
    const { rows } = await pool.query<Colaborador>(
      `SELECT ${COLUNAS} FROM "Colaborador"
       WHERE ($1::text IS NULL OR strpos(lower(nome), lower($1)) > 0)
         AND ($2::boolean IS NULL OR ativo = $2)
       ORDER BY nome, id`,
      [filtro.nome ?? null, filtro.ativo ?? null],
    );
    return rows;
  }

  async buscarPorId(id: number): Promise<Colaborador | null> {
    const { rows } = await pool.query<Colaborador>(`SELECT ${COLUNAS} FROM "Colaborador" WHERE id = $1`, [id]);
    return rows[0] ?? null;
  }

  async criar(dados: ColaboradorInput, usuarioId: number, validarCargo: ValidarCargo): Promise<Colaborador> {
    return emTransacao(async (client) => {
      const carga = await lerCargaHoraria(client, dados.cargoId);
      validarCargo(carga, { tipoContrato: dados.tipoContrato, ativo: true }); // todo cadastro nasce ativo

      const { rows } = await client.query<Colaborador>(
        `INSERT INTO "Colaborador"
           (nome, cpf, email, telefone, "dataAdmissao", "tipoContrato", salario, "dataFim", "cargoId")
         VALUES ($1, $2, $3, $4, $5::timestamp AT TIME ZONE 'UTC', $6, $7, $8::timestamp AT TIME ZONE 'UTC', $9)
         RETURNING ${COLUNAS}`,
        valores(dados),
      );
      const colaborador = rows[0]!; // o INSERT que não falha sempre devolve a linha

      await registrarAuditoria(client, { usuarioId, acao: "CRIAR", entidade: "Colaborador", entidadeId: colaborador.id });
      return colaborador;
    });
  }

  async editar(id: number, dados: ColaboradorInput, usuarioId: number, validarCargo: ValidarCargo): Promise<Colaborador | null> {
    return emTransacao(async (client) => {
      // Primeiro vê se existe, para responder 404 antes de reclamar do cargo.
      // NO KEY UPDATE: não bloqueia a conferência da chave estrangeira feita ao
      // excluir um cargo, o que causaria deadlock
      const atual = await client.query<{ ativo: boolean }>(
        `SELECT ativo FROM "Colaborador" WHERE id = $1 FOR NO KEY UPDATE`,
        [id],
      );
      if (!atual.rows[0]) return null;

      const carga = await lerCargaHoraria(client, dados.cargoId);
      validarCargo(carga, { tipoContrato: dados.tipoContrato, ativo: atual.rows[0].ativo });

      const { rows } = await client.query<Colaborador>(
        `UPDATE "Colaborador"
         SET nome = $1, cpf = $2, email = $3, telefone = $4,
             "dataAdmissao" = $5::timestamp AT TIME ZONE 'UTC', "tipoContrato" = $6, salario = $7,
             "dataFim" = $8::timestamp AT TIME ZONE 'UTC', "cargoId" = $9
         WHERE id = $10 RETURNING ${COLUNAS}`,
        [...valores(dados), id],
      );

      await registrarAuditoria(client, { usuarioId, acao: "EDITAR", entidade: "Colaborador", entidadeId: id });
      return rows[0]!; // a linha está travada, então o UPDATE sempre a encontra
    });
  }

  async alterarStatus(id: number, ativo: boolean, usuarioId: number, validarCargo: ValidarCargo): Promise<Colaborador | null> {
    return emTransacao(async (client) => {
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
      return colaborador;
    });
  }
}
