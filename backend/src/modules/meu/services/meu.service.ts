import { AppError } from "../../../shared/errors/app-error.js";
import { diasEntre, hojeNoBrasil } from "../../../shared/regras/datas.js";
import { periodosDeFerias } from "../../../shared/regras/ferias.js";
import { montarPendencias, type Pendencia } from "../../../shared/regras/pendencias.js";
import { FiltroPendenciaSchema } from "../../pendencia/dto/pendencia.dto.js";
import type { IMeuRepository, IMeuService, MeusDados, RegistroDoUsuario } from "../interfaces/meu.interfaces.js";

// Só as injustificadas reduzem as férias (art. 130)
const injustificadas = (registro: RegistroDoUsuario) => registro.faltas.filter((f) => !f.justificada).map((f) => f.data);

// Os dados do próprio usuário (RF42), só leitura
export class MeuService implements IMeuService {
  constructor(private readonly meuRepository: IMeuRepository) {}

  async dados(usuarioId: number): Promise<MeusDados> {
    const registro = await this.registro(usuarioId);
    const { cadastro, ferias } = registro;
    const hoje = hojeNoBrasil();

    // Saldo é regra da CLT, e só faz sentido para quem está na empresa.
    // Período com o prazo vencido fica de fora, como nas pendências: se as férias antigas
    // não foram lançadas, ele apareceria como não tirado
    const temSaldo = registro.ativo && cadastro.tipoContrato === "CLT";
    const periodos = !temSaldo ? [] : periodosDeFerias(
      cadastro.dataAdmissao,
      ferias.map((f) => ({ tipo: "FERIAS" as const, ...f })),
      hoje,
      injustificadas(registro),
    ).filter((p) => p.diasRestantes > 0 && p.limite >= hoje);

    return {
      cadastro,
      ferias: { periodos, historico: ferias.map((f) => ({ ...f, dias: diasEntre(f.inicio, f.fim) })) },
      faltas: registro.faltas,
      vales: registro.vales,
    };
  }

  // A mesma regra das pendências da equipe, só com a própria pessoa (inclusive o exame, que é dela)
  async pendencias(usuarioId: number, filtro: unknown): Promise<Pendencia[]> {
    const resultado = FiltroPendenciaSchema.safeParse(filtro);
    if (!resultado.success) throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);

    const registro = await this.registro(usuarioId);
    if (!registro.ativo) return [];
    const { cadastro } = registro;
    return montarPendencias(
      [{
        id: registro.colaboradorId,
        nome: cadastro.nome,
        admissao: cadastro.dataAdmissao,
        tipoContrato: cadastro.tipoContrato,
        dataFim: cadastro.dataFim,
        vencimentoExame: registro.vencimentoExame,
        ferias: registro.ferias,
        faltas: injustificadas(registro),
      }],
      hojeNoBrasil(),
      resultado.data.dias,
    );
  }

  private async registro(usuarioId: number): Promise<RegistroDoUsuario> {
    const registro = await this.meuRepository.buscar(usuarioId);
    if (!registro) throw new AppError(404, "SEM_COLABORADOR", "Seu usuário não está ligado a um colaborador.");
    return registro;
  }
}
