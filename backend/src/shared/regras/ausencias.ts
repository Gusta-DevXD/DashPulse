import { AppError } from "../errors/app-error.js";

// O que a transação descobre sobre o período. admissao null: o colaborador não existe
export type ConferenciaAusencia = { admissao: string | null; sobrepoe: boolean; temFalta: boolean };

// Vale para o lançamento do RH e para o pedido do funcionário (RF43). Se lançar erro, nada é gravado.
// No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
export function exigirPeriodoLivre(inicio: string, { admissao, sobrepoe, temFalta }: ConferenciaAusencia): void {
  if (!admissao) throw new AppError(400, "COLABORADOR_INVALIDO", "Colaborador não encontrado.");
  if (inicio < admissao) {
    throw new AppError(400, "ANTES_DA_ADMISSAO", "A ausência não pode começar antes da admissão.");
  }
  if (sobrepoe) {
    throw new AppError(409, "AUSENCIA_SOBREPOSTA", "Já há férias ou afastamento registrado nessas datas.");
  }
  if (temFalta) throw new AppError(409, "FALTA_NO_PERIODO", "Há falta registrada dentro desse período.");
}
