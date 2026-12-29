import { z } from "zod";
import { IdSchema } from "../../../shared/validation/id.js";

export const LIMITE_POR_REGISTRO = 10;

// No colaborador, quem envia escolhe o tipo; na falta e no exame, a API define
const TIPOS_DOCUMENTO = ["CONTRATO", "DOCUMENTO", "OUTRO"] as const;
export type TipoAnexo = (typeof TIPOS_DOCUMENTO)[number] | "ATESTADO" | "ASO";

// De quem é o anexo: documento do colaborador, comprovante da falta ou ASO do exame
export type Destino = { entidade: "Colaborador" | "Falta" | "Exame"; id: number };

const Donos = z.object({
  colaboradorId: IdSchema.optional(),
  faltaId: IdSchema.optional(),
  exameId: IdSchema.optional(),
});
type Donos = z.infer<typeof Donos>;

const UM_DONO = "Informe só um: colaboradorId, faltaId ou exameId.";
const umDono = (q: Donos) => [q.colaboradorId, q.faltaId, q.exameId].filter((id) => id !== undefined).length === 1;

function paraDestino(q: Donos): Destino {
  if (q.faltaId !== undefined) return { entidade: "Falta", id: q.faltaId };
  if (q.exameId !== undefined) return { entidade: "Exame", id: q.exameId };
  return { entidade: "Colaborador", id: q.colaboradorId! }; // umDono já garantiu
}

// ?colaboradorId=3, ?faltaId=5 ou ?exameId=7
export const DestinoSchema = Donos.refine(umDono, UM_DONO).transform(paraDestino);

// O mesmo no envio, mais o tipo: ?colaboradorId=3&tipo=CONTRATO
const ESCOLHA_TIPO = "Escolha o tipo: contrato, documento ou outro.";
export const EnvioSchema = Donos.extend({ tipo: z.enum(TIPOS_DOCUMENTO, ESCOLHA_TIPO).optional() })
  .refine(umDono, UM_DONO)
  .refine((q) => q.colaboradorId === undefined || q.tipo !== undefined, ESCOLHA_TIPO)
  .refine((q) => q.colaboradorId !== undefined || q.tipo === undefined, "O tipo só vale para documentos do colaborador.")
  .transform((q) => {
    const destino = paraDestino(q);
    const tipo: TipoAnexo = q.tipo ?? (destino.entidade === "Falta" ? "ATESTADO" : "ASO");
    return { destino, tipo };
  });
