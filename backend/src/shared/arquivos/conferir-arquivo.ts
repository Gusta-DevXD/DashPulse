import { createHash } from "node:crypto";
import { z } from "zod";
import { AppError } from "../errors/app-error.js";
import { conferirPdf, type RecusaPdf } from "../regras/pdf.js";
import { semCaractereDeControle } from "../validation/texto.js";

// Conferência do arquivo recebido, usada por todo módulo que aceita envio

// Formatos aceitos: os primeiros bytes de todo arquivo desse tipo e as extensões do nome
const FORMATOS = {
  "application/pdf": { assinatura: [0x25, 0x50, 0x44, 0x46, 0x2d], extensoes: [".pdf"] }, // "%PDF-"
  "image/jpeg": { assinatura: [0xff, 0xd8, 0xff], extensoes: [".jpg", ".jpeg"] },
  "image/png": { assinatura: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], extensoes: [".png"] },
};
export type Formato = keyof typeof FORMATOS;

// O que a requisição trouxe, sem validar
export type ArquivoRecebido = { corpo: unknown; formato: string | undefined; nome: string | undefined };

// O arquivo já conferido, pronto para gravar
export interface ArquivoConferido {
  nomeArquivo: string;
  formato: Formato;
  tamanho: number; // bytes
  hash: string; // SHA-256 em hex
  conteudo: Buffer;
}

// O que a pessoa pode fazer em cada recusa
const PDF_RECUSADO: Record<RecusaPdf, string> = {
  ATIVO: "Este PDF tem script, arquivo embutido ou ação automática. Abra o arquivo, use Imprimir > Salvar como PDF e envie a cópia.",
  PROTEGIDO: "Este PDF é protegido por senha ou restrição. Envie uma cópia sem proteção.",
  ILEGIVEL: "Não foi possível conferir este PDF. Abra o arquivo, use Imprimir > Salvar como PDF e envie a cópia.",
};

// O nome chega codificado no cabeçalho X-Nome-Arquivo (cabeçalho HTTP não aceita acento)
const NomeArquivoSchema = z
  .string("Informe o nome do arquivo.")
  .trim()
  .min(1, "Informe o nome do arquivo.")
  .max(150, "O nome do arquivo deve ter no máximo 150 caracteres.")
  .refine(semCaractereDeControle, "O nome do arquivo tem um caractere inválido.")
  .refine((nome) => !/[\\/]/.test(nome), "O nome do arquivo não pode ter barra.");

// Descobre o formato pelo conteúdo: o que o navegador informa pode estar errado ou ser forjado
export function formatoDoConteudo(conteudo: Uint8Array): Formato | null {
  const formatos = Object.keys(FORMATOS) as Formato[];
  return formatos.find((f) => FORMATOS[f].assinatura.every((byte, i) => conteudo[i] === byte)) ?? null;
}

// "atestado.PDF" combina com PDF; "atestado.html", não: quem baixa abre no programa certo
export const extensaoCombina = (nome: string, formato: Formato) =>
  FORMATOS[formato].extensoes.some((extensao) => nome.toLowerCase().endsWith(extensao));

// Confere o nome, o formato e, no PDF, se há conteúdo ativo. Lança o erro que a pessoa vai ler
export async function conferirArquivo({ corpo, formato: informado, nome }: ArquivoRecebido): Promise<ArquivoConferido> {
  const nomeArquivo = lerNome(nome);

  // Corpo vazio, ou lido como JSON pelo app.ts, não chega como Buffer
  if (!Buffer.isBuffer(corpo) || corpo.length === 0) throw new AppError(400, "ARQUIVO_VAZIO", "Envie o arquivo.");

  const formato = formatoDoConteudo(corpo);
  if (!formato) throw new AppError(415, "FORMATO_INVALIDO", "Envie um arquivo PDF, JPEG ou PNG.");

  // O que o navegador informou e o nome precisam combinar com o conteúdo
  const tipoInformado = informado?.split(";")[0]!.trim().toLowerCase(); // ignora o "; charset=..."
  if (tipoInformado !== formato || !extensaoCombina(nomeArquivo, formato)) {
    throw new AppError(415, "FORMATO_INVALIDO", "O nome ou o formato do arquivo não combina com o conteúdo.");
  }

  if (formato === "application/pdf") {
    const recusa = await conferirPdf(corpo);
    if (recusa) throw new AppError(415, "PDF_RECUSADO", PDF_RECUSADO[recusa]);
  }

  // O hash identifica o arquivo na auditoria sem guardar o conteúdo lá
  const hash = createHash("sha256").update(corpo).digest("hex");
  return { nomeArquivo, formato, tamanho: corpo.length, hash, conteudo: corpo };
}

// O navegador manda o nome com encodeURIComponent
function lerNome(codificado: string | undefined): string {
  let nome: string | undefined;
  try {
    nome = codificado === undefined ? undefined : decodeURIComponent(codificado);
  } catch {
    throw new AppError(400, "VALIDACAO_INVALIDA", "O nome do arquivo está mal codificado.");
  }
  const resultado = NomeArquivoSchema.safeParse(nome);
  if (!resultado.success) throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
  return resultado.data;
}
