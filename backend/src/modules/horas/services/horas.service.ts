import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { hojeNoBrasil, limitesDoMes } from "../../../shared/regras/datas.js";
import { montarEspelho } from "../../../shared/regras/espelho.js";
import { FiltroEquipeSchema, FiltroEspelhoSchema, FiltroMeuEspelhoSchema } from "../dto/horas.dto.js";
import type { Espelho, EspelhoDaEquipe, IHorasRepository, IHorasService } from "../interfaces/horas.interfaces.js";

// Monta o espelho de horas. A regra do cálculo está em shared/regras/espelho.ts
export class HorasService implements IHorasService {
  // Depende só da interface, não do SQL
  constructor(private readonly horasRepository: IHorasRepository) {}

  // Para quem acompanha a equipe: o colaborador vem da URL
  async espelho(filtro: unknown): Promise<Espelho> {
    const { colaboradorId, de, ate } = this.validar(FiltroEspelhoSchema, filtro);
    return this.espelhoDoColaborador(colaboradorId, de, ate);
  }

  // Do próprio usuário: o colaborador vem do banco, a partir de quem está logado.
  // Mesmo que a URL traga outro colaboradorId, ele não é lido (RF42)
  async meuEspelho(usuarioId: number, filtro: unknown): Promise<Espelho> {
    const { de, ate } = this.validar(FiltroMeuEspelhoSchema, filtro);
    const colaboradorId = await this.horasRepository.colaboradorDoUsuario(usuarioId);
    if (!colaboradorId) {
      throw new AppError(404, "SEM_COLABORADOR", "Seu usuário não está ligado a um colaborador.");
    }
    return this.espelhoDoColaborador(colaboradorId, de, ate);
  }

  // Sem o limite de 366 dias da URL: o banco de horas lê desde o início do controle
  async espelhoDoColaborador(colaboradorId: number, de: string, ate: string): Promise<Espelho> {
    const dados = await this.horasRepository.dadosDoEspelho(colaboradorId, de, ate);
    if (!dados) throw new AppError(404, "COLABORADOR_NAO_ENCONTRADO", "Colaborador não encontrado.");

    const { colaborador } = dados;
    // Sem horário não há carga para comparar: melhor avisar do que inventar uma jornada
    if (!colaborador.horario) {
      throw new AppError(409, "COLABORADOR_SEM_HORARIO", "Este colaborador não tem horário cadastrado.");
    }

    const { dias, totais } = montarEspelho({ ...dados, admissao: colaborador.admissao, jornada: colaborador.horario.jornada }, de, ate, hojeNoBrasil());
    return {
      colaborador: { id: colaborador.id, nome: colaborador.nome },
      horario: { id: colaborador.horario.id, nome: colaborador.horario.nome },
      de,
      ate,
      dias,
      totais,
    };
  }

  // O mês de toda a equipe, com o mesmo cálculo do espelho. É o que a planilha usa
  async espelhoDaEquipe(filtro: unknown): Promise<EspelhoDaEquipe> {
    const { mes } = this.validar(FiltroEquipeSchema, filtro);
    const { de, ate } = limitesDoMes(mes);
    const hoje = hojeNoBrasil(); // um só para todos, mesmo que vire o dia no meio
    const equipe = await this.horasRepository.dadosDaEquipe(de, ate);

    const colaboradores = equipe.map((dados) => {
      const { id, nome, ativo, admissao, horario } = dados.colaborador;
      const colaborador = { id, nome, ativo };
      // Aqui a falta de horário não é erro: uma pessoa não pode impedir a lista das outras
      if (!horario) return { colaborador, horario: null, dias: [], totais: null };
      return {
        colaborador,
        horario: { id: horario.id, nome: horario.nome },
        ...montarEspelho({ ...dados, admissao, jornada: horario.jornada }, de, ate, hoje),
      };
    });
    return { mes, de, ate, colaboradores };
  }

  // Valida com qualquer schema e responde 400 com a mensagem do primeiro problema
  private validar<T extends z.ZodType>(schema: T, valor: unknown): z.infer<T> {
    const resultado = schema.safeParse(valor);
    if (!resultado.success) {
      throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    }
    return resultado.data;
  }
}
