import { diasEntre, somarDias } from "./datas.js";
import { periodosDeFerias } from "./ferias.js";

// Fim de cada fase do contrato de experiência (45 + 45 dias, art. 445 da CLT)
export const DIAS_EXPERIENCIA = [45, 90] as const;

export const TIPOS_PENDENCIA = ["EXAME", "EXPERIENCIA", "FERIAS", "ESTAGIO"] as const;
export type TipoPendencia = (typeof TIPOS_PENDENCIA)[number];
export type SituacaoPendencia = "VENCIDO" | "PROXIMO";

export interface Pendencia {
  colaboradorId: number;
  colaboradorNome: string;
  tipo: TipoPendencia;
  descricao: string;
  vencimento: string; // AAAA-MM-DD
  situacao: SituacaoPendencia;
  dias: number; // de hoje até o vencimento; negativo se já passou
}

// O que a regra precisa saber de cada colaborador ativo
export interface DadosPendencia {
  id: number;
  nome: string;
  admissao: string;
  tipoContrato: "CLT" | "ESTAGIO";
  dataFim: string | null;
  vencimentoExame: string | null; // do exame realizado mais recente
  ferias: { inicio: string; fim: string }[];
  faltas: string[]; // datas das faltas injustificadas (reduzem as férias, art. 130)
}

// Vencido só a partir do dia seguinte ao vencimento, como no status do exame
export const situacaoDe = (vencimento: string, hoje: string): SituacaoPendencia =>
  vencimento < hoje ? "VENCIDO" : "PROXIMO";

// Junta exames, experiência, férias e estágio que vencem até "dias" à frente.
// No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
export function montarPendencias(colaboradores: DadosPendencia[], hoje: string, dias: number): Pendencia[] {
  const ate = somarDias(hoje, dias);
  const pendencias: Pendencia[] = [];

  for (const c of colaboradores) {
    const incluir = (tipo: TipoPendencia, descricao: string, vencimento: string) =>
      pendencias.push({
        colaboradorId: c.id,
        colaboradorNome: c.nome,
        tipo,
        descricao,
        vencimento,
        situacao: situacaoDe(vencimento, hoje),
        dias: diasEntre(hoje, vencimento) - 1,
      });

    // Exame: só o mais recente conta; um mais antigo vencido já foi refeito
    if (c.vencimentoExame && c.vencimentoExame <= ate) incluir("EXAME", "Exame periódico a refazer", c.vencimentoExame);

    if (c.tipoContrato === "ESTAGIO") {
      // O fim do estágio aparece mesmo vencido: o contrato precisa ser encerrado ou renovado
      if (c.dataFim && c.dataFim <= ate) incluir("ESTAGIO", "Fim do contrato de estágio", c.dataFim);
      continue; // estágio não tem experiência nem férias CLT
    }

    // Experiência: só a próxima fase que ainda não passou
    const fase = DIAS_EXPERIENCIA.map((d) => somarDias(c.admissao, d - 1)).findIndex((fim) => fim >= hoje);
    if (fase >= 0) {
      const fim = somarDias(c.admissao, DIAS_EXPERIENCIA[fase]! - 1);
      if (fim <= ate) incluir("EXPERIENCIA", `Fim da experiência (${DIAS_EXPERIENCIA[fase]} dias)`, fim);
    }

    // Férias: períodos completos com saldo e prazo ainda aberto. O vencimento é o último
    // dia para começar o que falta sem pagar em dobro
    const ferias = c.ferias.map((f) => ({ tipo: "FERIAS" as const, ...f }));
    for (const p of periodosDeFerias(c.admissao, ferias, hoje, c.faltas)) {
      if (!p.completo || !p.iniciarAte || p.limite < hoje || p.iniciarAte > ate) continue;
      incluir("FERIAS", `Começar ${p.diasRestantes} dias de férias`, p.iniciarAte);
    }
  }

  return pendencias.sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.colaboradorNome.localeCompare(b.colaboradorNome));
}
