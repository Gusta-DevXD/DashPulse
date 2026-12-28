import type { BaseVale, DadosVale } from "../../../shared/regras/vales.js";
import type { PagamentoInput } from "../dto/fechamento-vale.dto.js";

// Os valores de um item. Dinheiro em texto ("11.00") para não perder precisão
interface Valores {
  valeId: number;
  colaboradorId: number;
  tipoNome: string;
  base: BaseVale;
  valor: string;
  dias: number | null; // null no MENSAL; no DIARIO da prévia, falta digitar (sem horário)
  faltas: number; // só a quantidade: o motivo não sai daqui
  ajuste: string;
  ajusteMotivo: string | null;
}

export interface NovoItem extends Valores {
  total: string;
}

// Uma linha da tela, na prévia ou no mês fechado
export interface ItemDoMes extends Valores {
  id: number | null; // null na prévia
  nome: string;
  cpf: string;
  total: string | null; // null: os dias ainda não foram digitados
  pagoEm: string | null; // AAAA-MM-DD
}

export interface MesDeVales {
  id: number | null; // null: prévia, ainda não fechado
  mes: string;
  faltasDe: string;
  faltasAte: string; // antes de faltasDe quando não há dia novo a descontar
  fechadoEm: string | null;
  fechadoPor: string | null; // e-mail
  impedimento: string | null; // na prévia, por que o mês não pode ser fechado
  podeReabrir: boolean;
  itens: ItemDoMes[];
}

export interface ItemHistorico extends NovoItem {
  id: number;
  mes: string;
  pagoEm: string | null;
}

// Tudo de um colaborador num tipo de vale, para calcular
export interface GrupoVale extends DadosVale {
  colaboradorId: number;
  usuarioId: number | null; // o login da pessoa, se tiver
  nome: string;
  cpf: string;
  tipoNome: string;
  valores: Map<number, string>; // valeId -> valor
}

export interface UltimoFechamento {
  mes: string;
  faltasAte: string;
}

export interface DadosDoMes {
  ultimo: UltimoFechamento | null;
  jaFechado: boolean;
  faltasDe: string;
  faltasAte: string;
  grupos: GrupoVale[];
}

// Rodam dentro da transação. Se lançarem erro, nada é gravado
export type MontarItens = (dados: DadosDoMes) => NovoItem[];
export type ValidarReabertura = (conferencia: { ultimo: boolean; pago: boolean }) => void;

export interface IFechamentoValeRepository {
  buscarFechado(mes: string): Promise<MesDeVales | null>;
  dadosDoMes(mes: string, hoje: string): Promise<DadosDoMes>;
  fechar(mes: string, hoje: string, usuarioId: number, montar: MontarItens): Promise<void>;
  reabrir(id: number, usuarioId: number, validar: ValidarReabertura): Promise<boolean>; // false = não existe
  // null = o fechamento não existe; false = algum item não é dele
  marcarPagamento(id: number, dados: PagamentoInput, usuarioId: number): Promise<string | false | null>; // devolve o mês
  historico(colaboradorId: number): Promise<ItemHistorico[]>;
}

// filtro, id e dados são "unknown": vêm da requisição sem validar
export interface IFechamentoValeService {
  buscarMes(filtro: unknown): Promise<MesDeVales>;
  fechar(dados: unknown, usuarioId: number): Promise<MesDeVales>;
  reabrir(id: unknown, usuarioId: number): Promise<void>;
  marcarPagamento(id: unknown, dados: unknown, usuarioId: number): Promise<MesDeVales>;
  historico(filtro: unknown): Promise<ItemHistorico[]>;
}
