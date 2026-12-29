import { baixarDaApi, chamarApi, enviarParaApi } from './api'

export type TipoAnexo = 'CONTRATO' | 'DOCUMENTO' | 'ATESTADO' | 'ASO' | 'OUTRO'

export type Anexo = {
  id: number
  solicitacaoId: number | null // atestado enviado pela própria pessoa, em Solicitações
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

export const enviarAnexo = (consulta: URLSearchParams, arquivo: File, formato: string) =>
  enviarParaApi<Anexo>(`/anexos?${consulta}`, arquivo, formato)

export const baixarAnexo = (id: number) => baixarDaApi(`/anexos/${id}/arquivo`)
export const excluirAnexo = (id: number) => chamarApi<null>(`/anexos/${id}`, { method: 'DELETE' })
