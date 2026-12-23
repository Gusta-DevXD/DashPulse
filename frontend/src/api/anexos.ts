import { baixarDaApi, chamarApi } from './api'

export type TipoAnexo = 'CONTRATO' | 'DOCUMENTO' | 'ATESTADO' | 'ASO' | 'OUTRO'

export type Anexo = {
  id: number
  tipo: TipoAnexo
  nomeArquivo: string
  tamanho: number // bytes
  enviadoEm: string
}

// De quem é o anexo: vira o ?colaboradorId=, ?faltaId= ou ?exameId= da API
export type DonoAnexo = { colaboradorId: string } | { faltaId: string } | { exameId: string }

// Nomes como aparecem na tela
export const NOMES_ANEXOS: Record<TipoAnexo, string> = {
  CONTRATO: 'Contrato',
  DOCUMENTO: 'Documento',
  ATESTADO: 'Atestado',
  ASO: 'ASO',
  OUTRO: 'Outro',
}

export const listarAnexos = (consulta: URLSearchParams) => chamarApi<Anexo[]>(`/anexos?${consulta}`)

// O arquivo é o corpo inteiro; o nome vai codificado porque cabeçalho HTTP não aceita acento
export const enviarAnexo = (consulta: URLSearchParams, arquivo: File, formato: string) =>
  chamarApi<Anexo>(`/anexos?${consulta}`, {
    method: 'POST',
    headers: { 'Content-Type': formato, 'X-Nome-Arquivo': encodeURIComponent(arquivo.name) },
    body: arquivo,
  })

export const baixarAnexo = (id: number) => baixarDaApi(`/anexos/${id}/arquivo`)
export const excluirAnexo = (id: number) => chamarApi<null>(`/anexos/${id}`, { method: 'DELETE' })
