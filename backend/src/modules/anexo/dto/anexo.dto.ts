import { z } from "zod";
import { IdSchema } from "../../../shared/validation/id.js";
import { semCaractereDeControle } from "../../../shared/validation/texto.js";

// 3 MB: abaixo do corte da Vercel (4,5 MB por requisição)
export const TAMANHO_MAXIMO = 3 * 1024 * 1024;
export const LIMITE_POR_REGISTRO = 10;

// Formatos aceitos: os primeiros bytes de todo arquivo desse tipo e as extensões do nome
const FORMATOS = {
  "application/pdf": { assinatura: [0x25, 0x50, 0x44, 0x46, 0x2d], extensoes: [".pdf"] }, // "%PDF-"
  "image/jpeg": { assinatura: [0xff, 0xd8, 0xff], extensoes: [".jpg", ".jpeg"] },
  "image/png": { assinatura: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], extensoes: [".png"] },
};
export type Formato = keyof typeof FORMATOS;

// Descobre o formato pelo conteúdo: o que o navegador informa pode estar errado ou ser forjado
export function formatoDoConteudo(conteudo: Uint8Array): Formato | null {
  const formatos = Object.keys(FORMATOS) as Formato[];
  return formatos.find((f) => FORMATOS[f].assinatura.every((byte, i) => conteudo[i] === byte)) ?? null;
}

// "atestado.PDF" combina com PDF; "atestado.html", não: quem baixa abre no programa certo
export const extensaoCombina = (nome: string, formato: Formato) =>
  FORMATOS[formato].extensoes.some((extensao) => nome.toLowerCase().endsWith(extensao));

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

// O nome chega codificado no cabeçalho X-Nome-Arquivo (cabeçalho HTTP não aceita acento)
export const NomeArquivoSchema = z
  .string("Informe o nome do arquivo.")
  .trim()
  .min(1, "Informe o nome do arquivo.")
  .max(150, "O nome do arquivo deve ter no máximo 150 caracteres.")
  .refine(semCaractereDeControle, "O nome do arquivo tem um caractere inválido.")
  .refine((nome) => !/[\\/]/.test(nome), "O nome do arquivo não pode ter barra.");
