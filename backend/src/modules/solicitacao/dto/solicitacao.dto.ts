import { z } from "zod";
import { LANCAMENTOS } from "../../../shared/regras/atestados.js";
import { diasEntre, hojeNoBrasil, somarAnos, somarDias } from "../../../shared/regras/datas.js";
import { data } from "../../../shared/validation/data.js";
import { semCaractereNulo, semControleExcetoQuebra, TEM_CARACTERE_VISIVEL } from "../../../shared/validation/texto.js";

// Iguais ao enum StatusSolicitacao do schema.prisma
export const STATUS_SOLICITACAO = ["ABERTA", "APROVADA", "RECUSADA", "CANCELADA"] as const;

// Iguais ao enum TipoSolicitacao do schema.prisma
export type TipoSolicitacao = "FERIAS" | "ATESTADO";

// Texto livre de até 500 caracteres. "campo" começa a mensagem: "O motivo", "A observação"
const texto = (campo: string, erro: string) =>
  z
    .string(erro)
    .trim()
    .max(500, `${campo} deve ter no máximo 500 caracteres.`)
    .refine(semCaractereNulo, `${campo} tem um caractere inválido.`)
    .refine(semControleExcetoQuebra, `${campo} tem um caractere inválido.`);

// O que a pessoa envia para pedir férias. Sem colaboradorId: ele sai do login
export const PedidoSchema = z
  .object(
    {
      // O limite de um ano é o mesmo do lançamento pelo RH
      inicio: data("a data de início")
        .refine((valor) => valor >= hojeNoBrasil(), "O início não pode ser antes de hoje.")
        .refine((valor) => valor <= somarAnos(hojeNoBrasil(), 1), "O início não pode passar de um ano à frente."),
      fim: data("a data de fim"),
      observacao: texto("A observação", "A observação deve ser um texto.").nullish().transform((valor) => valor || null),
    },
    "Envie os dados do pedido.",
  )
  .refine((p) => p.fim >= p.inicio, "O fim não pode ser antes do início.");

export type PedidoInput = z.infer<typeof PedidoSchema>;

// As datas do atestado, que vêm na URL porque o corpo é o arquivo. Os limites pegam erro de digitação
const MAXIMO_DE_ATRASO = 90;
const MAXIMO_DE_DIAS = 180;
export const AtestadoSchema = z
  .object({
    inicio: data("o primeiro dia do atestado")
      .refine((valor) => valor <= hojeNoBrasil(), "O atestado não pode começar depois de hoje.")
      .refine(
        (valor) => valor >= somarDias(hojeNoBrasil(), -MAXIMO_DE_ATRASO),
        `O atestado começou há mais de ${MAXIMO_DE_ATRASO} dias. Fale com o RH.`,
      ),
    fim: data("o último dia do atestado"),
  })
  .refine((p) => p.fim >= p.inicio, "O último dia não pode ser antes do primeiro.")
  .refine((p) => diasEntre(p.inicio, p.fim) <= MAXIMO_DE_DIAS, `O atestado pode ter até ${MAXIMO_DE_DIAS} dias. Fale com o RH.`);

export type AtestadoInput = z.infer<typeof AtestadoSchema>;

// { aprovada: true } ou { aprovada: false, motivo }: quem recusa precisa explicar.
// No atestado, a aprovação diz como lançar: { aprovada: true, lancamento: "FALTAS" }
const SEM_MOTIVO = "Informe o motivo da recusa.";
export const RespostaSchema = z.discriminatedUnion(
  "aprovada",
  [
    z.object({ aprovada: z.literal(true), lancamento: z.enum(LANCAMENTOS, "Escolha faltas ou afastamento.").optional() }),
    z.object({ aprovada: z.literal(false), motivo: texto("O motivo", SEM_MOTIVO).regex(TEM_CARACTERE_VISIVEL, SEM_MOTIVO) }),
  ],
  "Diga se o pedido foi aprovado ou recusado.",
);

export type RespostaInput = z.infer<typeof RespostaSchema>;

// ?status=ABERTA, opcional
export const FiltroSolicitacaoSchema = z.object({ status: z.enum(STATUS_SOLICITACAO, "Status inválido.").optional() });
