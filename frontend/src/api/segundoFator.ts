import { chamarApi } from './api'

// obrigatorio: o perfil decide. ativo: o código é pedido no login
export type OpcaoCodigo = { obrigatorio: boolean; ativo: boolean }

export const buscarOpcaoCodigo = () => chamarApi<OpcaoCodigo>('/auth/segundo-fator')
export const mudarOpcaoCodigo = (ativo: boolean, senhaAtual: string) =>
  chamarApi<OpcaoCodigo>('/auth/segundo-fator', { method: 'PUT', body: JSON.stringify({ ativo, senhaAtual }) })
