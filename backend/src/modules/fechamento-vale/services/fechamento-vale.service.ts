import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { hojeNoBrasil, limitesDoMes, somarDias } from "../../../shared/regras/datas.js";
import { calcularVale, deCentavos, paraCentavos, totalDoVale } from "../../../shared/regras/vales.js";
import { IdSchema } from "../../../shared/validation/id.js";
import {
  FechamentoSchema, FiltroHistoricoSchema, FiltroMesSchema, PagamentoSchema, type FechamentoInput,
} from "../dto/fechamento-vale.dto.js";
import type {
  DadosDoMes, IFechamentoValeRepository, IFechamentoValeService, ItemDoMes, ItemHistorico, MesDeVales, NovoItem,
} from "../interfaces/fechamento-vale.interfaces.js";

// Prévia, fechamento e pagamento dos vales de um mês. A conta está em shared/regras/vales.ts
export class FechamentoValeService implements IFechamentoValeService {
  // Depende só da interface, não do SQL
  constructor(private readonly repository: IFechamentoValeRepository) {}

  async buscarMes(filtro: unknown): Promise<MesDeVales> {
    const { mes } = this.validar(FiltroMesSchema, filtro);
    const fechado = await this.repository.buscarFechado(mes);
    if (fechado) return fechado;

    const hoje = hojeNoBrasil();
    const dados = await this.repository.dadosDoMes(mes, hoje);
    const anterior = dados.ultimo !== null && mes < dados.ultimo.mes;
    return {
      id: null, mes, faltasDe: dados.faltasDe, faltasAte: dados.faltasAte,
      fechadoEm: null, fechadoPor: null, podeReabrir: false,
      impedimento: this.impedimento(mes, dados, hoje)?.message ?? null,
      // As faltas desse mês já saíram do fechamento seguinte: a conta daqui enganaria
      itens: anterior ? [] : this.calcular(mes, dados),
    };
  }

  async fechar(dados: unknown, usuarioId: number): Promise<MesDeVales> {
    const { mes, itens } = this.validar(FechamentoSchema, dados);
    const hoje = hojeNoBrasil();

    // Recalcula dentro da transação, com os vales travados: a tela pode estar desatualizada
    await this.repository.fechar(mes, hoje, usuarioId, (doBanco) => {
      const impedimento = this.impedimento(mes, doBanco, hoje);
      if (impedimento) throw impedimento;
      const proprio = doBanco.grupos.find((grupo) => grupo.usuarioId === usuarioId)?.colaboradorId;
      return this.conferir(mes, this.calcular(mes, doBanco), itens, proprio);
    });
    return this.mesFechado(mes);
  }

  async reabrir(id: unknown, usuarioId: number): Promise<void> {
    const reabriu = await this.repository.reabrir(this.validar(IdSchema, id), usuarioId, ({ ultimo, pago }) => {
      if (!ultimo) throw new AppError(409, "NAO_E_O_ULTIMO", "Só o último mês fechado pode ser reaberto.");
      if (pago) throw new AppError(409, "MES_PAGO", "Há vales pagos neste mês. Desmarque os pagamentos antes de reabrir.");
    });
    if (!reabriu) throw this.naoEncontrado();
  }

  async marcarPagamento(id: unknown, dados: unknown, usuarioId: number): Promise<MesDeVales> {
    const fechamentoId = this.validar(IdSchema, id);
    const pagamento = this.validar(PagamentoSchema, dados);
    if (pagamento.pagoEm !== null && pagamento.pagoEm > hojeNoBrasil()) {
      throw new AppError(400, "DATA_FUTURA", "A data do pagamento não pode ser futura.");
    }
    const mes = await this.repository.marcarPagamento(fechamentoId, pagamento, usuarioId);
    if (mes === null) throw this.naoEncontrado();
    if (mes === false) throw new AppError(400, "ITEM_INVALIDO", "Há um item que não é deste mês.");
    return this.mesFechado(mes);
  }

  async historico(filtro: unknown): Promise<ItemHistorico[]> {
    return this.repository.historico(this.validar(FiltroHistoricoSchema, filtro).colaboradorId);
  }

  // Por que o mês não pode ser fechado. null: pode
  private impedimento(mes: string, { ultimo, jaFechado }: DadosDoMes, hoje: string): AppError | null {
    if (jaFechado) return new AppError(409, "MES_JA_FECHADO", "Este mês já foi fechado.");
    if (ultimo && mes < ultimo.mes) {
      return new AppError(409, "MES_ANTERIOR", "Já existe um mês mais novo fechado: este não pode mais ser fechado.");
    }
    // O dia seguinte ao último deste mês cai no mês seguinte
    const seguinte = somarDias(limitesDoMes(hoje.slice(0, 7)).ate, 1).slice(0, 7);
    if (mes > seguinte) return new AppError(409, "MES_FUTURO", "Só dá para fechar até o mês que vem.");
    return null;
  }

  // As linhas da prévia, ainda sem ajuste. Quem não tem horário fica sem dias e sem total
  private calcular(mes: string, dados: DadosDoMes): ItemDoMes[] {
    return dados.grupos.flatMap((grupo) =>
      calcularVale(grupo, mes, dados.faltasDe, dados.faltasAte).map(({ valeId, dias, faltas }) => {
        const valor = grupo.valores.get(valeId)!; // a vigência veio deste mesmo grupo
        const { base } = grupo;
        return {
          id: null, valeId, colaboradorId: grupo.colaboradorId, nome: grupo.nome, cpf: grupo.cpf,
          tipoNome: grupo.tipoNome, base, valor, dias, faltas, ajuste: "0.00", ajusteMotivo: null,
          total: base === "DIARIO" && dias === null
            ? null
            : deCentavos(totalDoVale({ base, valor: paraCentavos(valor), dias, faltas, ajuste: 0 })),
          pagoEm: null,
        };
      }),
    );
  }

  // Junta os dias e ajustes digitados e confere, item a item, com o que a tela mostrou.
  // "proprio": o colaborador de quem está fechando, que não pode digitar nada no próprio vale
  private conferir(mes: string, calculados: ItemDoMes[], enviados: FechamentoInput["itens"], proprio?: number): NovoItem[] {
    const mudou = () =>
      new AppError(409, "VALORES_MUDARAM", "Os valores mudaram desde que a tela foi aberta. Atualize e confira de novo.");
    if (calculados.length === 0) throw new AppError(409, "MES_SEM_VALES", "Ninguém recebe vale neste mês.");
    const porVale = new Map(enviados.map((e) => [e.valeId, e]));
    if (porVale.size !== calculados.length) throw mudou();

    const diasDoMes = Number(limitesDoMes(mes).ate.slice(8));
    return calculados.map((item) => {
      const enviado = porVale.get(item.valeId);
      if (!enviado) throw mudou();
      const faltamDias = item.base === "DIARIO" && item.dias === null;
      if (item.colaboradorId === proprio && (faltamDias || enviado.ajuste !== 0)) {
        throw new AppError(409, "PROPRIO_VALE", "Você não pode lançar dias nem ajuste no seu próprio vale: outra pessoa autorizada precisa fechar o mês.");
      }

      let { dias } = item;
      if (faltamDias) {
        if (enviado.dias == null) throw new AppError(400, "FALTAM_DIAS", `Informe os dias de ${item.nome}: não há horário cadastrado.`);
        if (enviado.dias > diasDoMes) throw new AppError(400, "DIAS_DEMAIS", `Os dias de ${item.nome} passam dos dias do mês.`);
        dias = enviado.dias;
      } else if (enviado.dias != null && enviado.dias !== dias) {
        // Inclui quem ganhou um horário depois que a tela abriu
        throw mudou();
      }

      const ajuste = paraCentavos(enviado.ajuste);
      const total = totalDoVale({ base: item.base, valor: paraCentavos(item.valor), dias, faltas: item.faltas, ajuste });
      if (total !== paraCentavos(enviado.total)) throw mudou();

      const { valeId, colaboradorId, tipoNome, base, valor, faltas } = item;
      return {
        valeId, colaboradorId, tipoNome, base, valor, dias, faltas,
        ajuste: deCentavos(ajuste), ajusteMotivo: ajuste === 0 ? null : enviado.ajusteMotivo!, // o schema exige o motivo
        total: deCentavos(total),
      };
    });
  }

  private async mesFechado(mes: string): Promise<MesDeVales> {
    const fechado = await this.repository.buscarFechado(mes);
    if (!fechado) throw this.naoEncontrado(); // reaberto por outra pessoa logo em seguida
    return fechado;
  }

  // Valida com qualquer schema e responde 400 com a mensagem do primeiro problema
  private validar<T extends z.ZodType>(schema: T, valor: unknown): z.infer<T> {
    const resultado = schema.safeParse(valor);
    if (!resultado.success) {
      throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    }
    return resultado.data;
  }

  private naoEncontrado(): AppError {
    return new AppError(404, "FECHAMENTO_NAO_ENCONTRADO", "Fechamento não encontrado.");
  }
}
