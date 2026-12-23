import { AppError } from "../../../shared/errors/app-error.js";
import { fontesDo, montarCalendario, type ItemCalendario } from "../../../shared/regras/calendario.js";
import { limitesDoMes } from "../../../shared/regras/datas.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import { FiltroCalendarioSchema } from "../dto/calendario.dto.js";
import type { ICalendarioRepository, ICalendarioService } from "../interfaces/calendario.interfaces.js";

// Valida o mês, descobre o que o perfil vê e deixa a regra pura montar a lista
export class CalendarioService implements ICalendarioService {
  constructor(private readonly calendarioRepository: Pick<ICalendarioRepository, "listar">) {}

  async listar(filtro: unknown, usuario: { id: number; perfil: Perfil }): Promise<ItemCalendario[]> {
    const resultado = FiltroCalendarioSchema.safeParse(filtro);
    if (!resultado.success) throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    const { de, ate } = limitesDoMes(resultado.data.mes);
    const fontes = fontesDo(usuario.perfil);
    return montarCalendario(await this.calendarioRepository.listar(de, ate, fontes, usuario.id), fontes);
  }
}
