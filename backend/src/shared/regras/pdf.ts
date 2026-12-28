import { promisify } from "node:util";
import { constants, inflateRaw } from "node:zlib";

const abrir = promisify(inflateRaw);

// Por que o PDF foi recusado: faz algo além de mostrar páginas, tem senha ou não deu para conferir
export type RecusaPdf = "ATIVO" | "PROTEGIDO" | "ILEGIVEL";

// Limites contra arquivo feito para travar a API: 3 MB comprimidos podem virar gigabytes
const MAXIMO_ABERTO = 60 * 1024 * 1024;
const MAXIMO_BLOCOS = 2000;

// O PDF aceita letras em código nos nomes: "/J#61vaScript" é "/JavaScript". Cada letra é
// procurada das duas formas, porque decodificar o arquivo inteiro gastaria memória demais
const letra = (c: string) => {
  const codigo = c.charCodeAt(0).toString(16).replace(/[a-f]/, (h) => `[${h}${h.toUpperCase()}]`);
  return `(?:${c}|#${codigo})`;
};
// Um nome só termina em espaço ou delimitador: "/Launch" não é "/LaunchDate"
const nome = (...nomes: string[]) =>
  new RegExp(`/(?:${nomes.map((n) => [...n].map(letra).join("")).join("|")})(?=[\\0\\s/<>[\\](){}%]|$)`);

// Script, abrir programa ou outro arquivo, arquivo embutido, mídia e envio de dados
const ATIVO = nome(
  "JavaScript", "Launch", "EmbeddedFile", "EmbeddedFiles", "RichMedia", "XFA",
  "Rendition", "SubmitForm", "ImportData", "GoToR", "GoToE",
);
const PROTEGIDO = nome("Encrypt");
const BLOCO_DE_OBJETOS = nome("ObjStm");
const COMPRIMIDO = nome("Filter", "F");
// Formas de guardar que a conferência não desfaz. Programas comuns não usam em bloco de objetos
const OUTRA_FORMA = nome(
  "ASCIIHexDecode", "AHx", "ASCII85Decode", "A85", "LZWDecode", "LZW", "RunLengthDecode", "RL",
  "Crypt", "DecodeParms", "DP",
);

// Procura o que um atestado ou contrato não precisa ter. Não é antivírus: não acha falha
// explorada no programa que abre o arquivo. null = pode guardar
export async function conferirPdf(conteudo: Buffer): Promise<RecusaPdf | null> {
  const texto = conteudo.toString("latin1"); // um caractere por byte: as posições são as mesmas
  if (PROTEGIDO.test(texto)) return "PROTEGIDO";
  if (ATIVO.test(texto)) return "ATIVO";

  // Os objetos também podem estar em blocos comprimidos: abre cada um e procura de novo
  let blocos = 0;
  let restante = MAXIMO_ABERTO;
  let fimAnterior = 0;
  for (const inicio of texto.matchAll(/(?<!end)stream[ \t]*(?:\r\n|\n|\r)/g)) {
    if (++blocos > MAXIMO_BLOCOS) return "ILEGIVEL";

    // A descrição do bloco vem logo antes dele
    const descricao = texto.slice(fimAnterior, inicio.index);
    fimAnterior = inicio.index + inicio[0].length;
    const deObjetos = BLOCO_DE_OBJETOS.test(descricao);
    if (deObjetos && OUTRA_FORMA.test(descricao)) return "ILEGIVEL";

    try {
      // Pula os 2 bytes de cabeçalho e não confere a soma do fim: leitores de PDF abrem
      // mesmo com ela errada. Z_SYNC_FLUSH: idem para o bloco cortado no fim
      const aberto = await abrir(conteudo.subarray(fimAnterior + 2), {
        maxOutputLength: restante, finishFlush: constants.Z_SYNC_FLUSH,
      });
      restante -= aberto.length;
      if (ATIVO.test(aberto.toString("latin1"))) return "ATIVO";
      if (restante <= 0) return "ILEGIVEL";
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") return "ILEGIVEL";
      // Foto e fonte podem não ser comprimidas assim, e tudo bem. Bloco de objetos precisa abrir
      if (deObjetos && COMPRIMIDO.test(descricao)) return "ILEGIVEL";
    }
  }
  return null;
}
