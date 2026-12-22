import { useEffect, useState } from 'react'
import { ApiError } from './api/api'

// Recusa da API (4xx, como "sem horário"): tentar de novo dá o mesmo resultado.
// 408 e 429 são de momento, então podem passar numa nova tentativa
const definitiva = (falha: unknown) => falha instanceof ApiError && falha.status >= 400 && falha.status < 500 && ![408, 429].includes(falha.status)

// Busca um dado quando a "chave" muda. Uma resposta antiga, que chegue depois de outra chave, é descartada.
// "ativo" falso: não busca (falta escolher algo). Enquanto a chave atual não respondeu, "dados" e "erro" ficam vazios
export function useBusca<T>(buscar: () => Promise<T>, chave: string, ativo = true, falhaPadrao = 'Não foi possível carregar.') {
  const [resultado, setResultado] = useState<{ chave: string; dados?: T; erro?: string; definitivo?: boolean }>()
  const [tentativa, setTentativa] = useState(0)
  const completa = `${chave}#${tentativa}`

  useEffect(() => {
    if (!ativo) return
    let vale = true
    buscar().then(
      (dados) => vale && setResultado({ chave: completa, dados }),
      (falha) => vale && setResultado({ chave: completa, erro: falha instanceof ApiError ? falha.message : falhaPadrao, definitivo: definitiva(falha) }),
    )
    return () => {
      vale = false
    }
    // "buscar" muda a cada renderização; a chave é quem diz quando buscar de novo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completa, ativo])

  const atual = ativo && resultado?.chave === completa ? resultado : undefined
  return { dados: atual?.dados, erro: atual?.erro, definitivo: !!atual?.definitivo, carregando: ativo && !atual, recarregar: () => setTentativa((n) => n + 1) }
}
