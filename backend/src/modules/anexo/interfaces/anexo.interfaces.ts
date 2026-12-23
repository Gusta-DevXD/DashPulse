import type { Destino, Formato, TipoAnexo } from "../dto/anexo.dto.js";

// Anexo como sai nas listas e na auditoria: tudo, menos o conteúdo
export interface Anexo {
  id: number;
  colaboradorId: number;
  faltaId: number | null;
  exameId: number | null;
  tipo: TipoAnexo;
  nomeArquivo: string;
  formato: Formato;
  tamanho: number; // bytes
  hash: string; // SHA-256 em hex
  enviadoPorId: number;
  enviadoEm: Date;
}

// O arquivo já conferido, pronto para gravar
export type NovoAnexo = Pick<Anexo, "tipo" | "nomeArquivo" | "formato" | "tamanho" | "hash"> & { conteudo: Buffer };

// O que vai no download
export type ArquivoAnexo = Pick<Anexo, "nomeArquivo" | "formato"> & { conteudo: Buffer };

// O que a requisição trouxe, sem validar
export type ArquivoRecebido = { corpo: unknown; formato: string | undefined; nome: string | undefined };

// O que o repository descobre na transação para o service decidir.
// colaboradorId null: o registro que receberia o anexo não existe
export type ConferenciaAnexo = { colaboradorId: number | null; quantidade: number };
// Se lançar erro, nada é gravado
export type ValidarAnexo = (conferencia: ConferenciaAnexo) => void;

// Acesso ao banco. O usuarioId vai para a auditoria, inclusive no download
export interface IAnexoRepository {
  listar(destino: Destino): Promise<Anexo[]>;
  criar(destino: Destino, anexo: NovoAnexo, usuarioId: number, validar: ValidarAnexo): Promise<Anexo>;
  baixar(id: number, usuarioId: number): Promise<ArquivoAnexo | null>; // null = não existe
  excluir(id: number, usuarioId: number): Promise<boolean>; // false = não existe
}

// filtro, id e arquivo vêm da requisição sem validar
export interface IAnexoService {
  listar(filtro: unknown): Promise<Anexo[]>;
  enviar(filtro: unknown, arquivo: ArquivoRecebido, usuarioId: number): Promise<Anexo>;
  baixar(id: unknown, usuarioId: number): Promise<ArquivoAnexo>;
  excluir(id: unknown, usuarioId: number): Promise<void>;
}
