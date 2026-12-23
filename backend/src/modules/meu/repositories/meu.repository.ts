import { pool } from "../../../shared/database/pool.js";
import type { IMeuRepository, MeuVale, MinhaFalta, RegistroDoUsuario } from "../interfaces/meu.interfaces.js";

// As datas saem como texto, lidas em UTC, como nos outros módulos
const DIA = (coluna: string) => `to_char(${coluna} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;

interface LinhaColaborador {
  id: number;
  ativo: boolean;
  nome: string;
  cargo: string;
  dataAdmissao: string;
  tipoContrato: "CLT" | "ESTAGIO";
  dataFim: string | null;
  salario: string;
}

export class MeuRepository implements IMeuRepository {
  async buscar(usuarioId: number): Promise<RegistroDoUsuario | null> {
    // A única porta de entrada é o usuário logado: as outras consultas usam o id que sai daqui
    const colaboradores = await pool.query<LinhaColaborador>(
      `SELECT c.id, c.ativo, c.nome, g.nome AS cargo, ${DIA('c."dataAdmissao"')} AS "dataAdmissao",
              c."tipoContrato", ${DIA('c."dataFim"')} AS "dataFim", c.salario
       FROM "Colaborador" c JOIN "Cargo" g ON g.id = c."cargoId"
       WHERE c."usuarioId" = $1`,
      [usuarioId],
    );
    if (!colaboradores.rows[0]) return null;
    const { id, ativo, ...cadastro } = colaboradores.rows[0];

    const [ferias, faltas, exames, vales] = await Promise.all([
      pool.query<{ inicio: string; fim: string }>(
        `SELECT ${DIA("inicio")} AS inicio, ${DIA("fim")} AS fim FROM "Ausencia"
         WHERE "colaboradorId" = $1 AND tipo = 'FERIAS' ORDER BY "Ausencia".inicio DESC`,
        [id],
      ),
      pool.query<MinhaFalta>(
        `SELECT ${DIA("data")} AS data, justificada, motivo FROM "Falta"
         WHERE "colaboradorId" = $1 ORDER BY "Falta".data DESC`,
        [id],
      ),
      // Vencimento do exame realizado mais recente (o que vale agora)
      pool.query<{ vencimento: string | null }>(
        `SELECT ${DIA('"dataVencimento"')} AS vencimento FROM "Exame"
         WHERE "colaboradorId" = $1 AND "dataRealizacao" IS NOT NULL
         ORDER BY "dataRealizacao" DESC, id DESC LIMIT 1`,
        [id],
      ),
      // Só o que entrou num mês fechado
      pool.query<MeuVale>(
        `SELECT f.mes, i."tipoNome", i.total::text AS total, ${DIA('i."pagoEm"')} AS "pagoEm"
         FROM "ItemVale" i JOIN "FechamentoVale" f ON f.id = i."fechamentoId"
         WHERE i."colaboradorId" = $1 ORDER BY f.mes DESC, i."tipoNome", i.id`,
        [id],
      ),
    ]);

    return {
      colaboradorId: id,
      ativo,
      cadastro,
      ferias: ferias.rows,
      faltas: faltas.rows,
      vencimentoExame: exames.rows[0]?.vencimento ?? null,
      vales: vales.rows,
    };
  }
}
