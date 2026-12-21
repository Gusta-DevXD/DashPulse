import { AppError } from "../../../shared/errors/app-error.js";
import { hojeNoBrasil } from "../../../shared/regras/datas.js";
import { montarPendencias, type Pendencia } from "../../../shared/regras/pendencias.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import { FiltroPendenciaSchema } from "../dto/pendencia.dto.js";
import type { IPendenciaRepository, IPendenciaService } from "../interfaces/pendencia.interfaces.js";

// Exame é dado de saúde (LGPD): só quem acessa a tela de exames vê esses vencimentos
const VE_EXAMES: readonly Perfil[] = ["ADMIN", "RH"];

// Valida o prazo, busca os dados e deixa a regra pura montar a lista
export class PendenciaService implements IPendenciaService {
  constructor(private readonly pendenciaRepository: Pick<IPendenciaRepository, "listarDados">) {}

  async listar(filtro: unknown, perfil: Perfil): Promise<Pendencia[]> {
    const resultado = FiltroPendenciaSchema.safeParse(filtro);
    if (!resultado.success) throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    const pendencias = montarPendencias(await this.pendenciaRepository.listarDados(), hojeNoBrasil(), resultado.data.dias);
    return VE_EXAMES.includes(perfil) ? pendencias : pendencias.filter((p) => p.tipo !== "EXAME");
  }
}
