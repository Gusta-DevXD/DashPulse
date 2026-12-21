import { useEffect, useState } from 'react'
import { ApiError } from './api/api'

// Busca um dado quando a "chave" muda. Uma resposta antiga, que chegue depois de outra chave, é descartada.
// "ativo" falso: não busca (falta escolher algo). Enquanto a chave atual não respondeu, "dados" e "erro" ficam vazios
export function useBusca<T>(buscar: () => Promise<T>, chave: string, ativo = true, falhaPadrao = 'Não foi possível carregar.') {
  const [resultado, setResultado] = useState<{ chave: string; dados?: T; erro?: string }>()
  const [tentativa, setTentativa] = useState(0)
  const completa = `${chave}#${tentativa}`

  useEffect(() => {
    if (!ativo) return
    let vale = true
    buscar().then(
      (dados) => vale && setResultado({ chave: completa, dados }),
      (falha) => vale && setResultado({ chave: completa, erro: falha instanceof ApiError ? falha.message : falhaPadrao }),
    )
    return () => {
      vale = false
    }
    // "buscar" muda a cada renderização; a chave é quem diz quando buscar de novo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completa, ativo])

  const atual = ativo && resultado?.chave === completa ? resultado : undefined
  return { dados: atual?.dados, erro: atual?.erro, carregando: ativo && !atual, recarregar: () => setTentativa((n) => n + 1) }
}
