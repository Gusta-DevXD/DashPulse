import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ApiError } from '../api/api'
import { buscarMes, fecharMes, marcarPagamento, reabrirMes } from '../api/vales'
import Aviso from '../components/Aviso'
import Falha from '../components/Falha'
import MesFechado from '../components/MesFechado'
import PreviaVales from '../components/PreviaVales'
import SeletorMes from '../components/SeletorMes'
import Titulo from '../components/Titulo'
import { ERRO } from '../estilos'
import type { Digitado } from '../fechamento'
import { data, hojeLocal } from '../formato'
import { ehMes, mesDe } from '../tempo'
import { useAvisoDeSaida } from '../useAvisoDeSaida'
import { useBusca } from '../useBusca'

const DESCARTAR = 'O que foi digitado neste mês ainda não foi guardado e será perdido. Continuar?'

// Os vales de um mês: a prévia, para conferir e fechar, ou o mês já fechado, para pagar.
// ADMIN, RH e FINANCEIRO veem; só ADMIN e FINANCEIRO alteram (podeFechar)
export default function Vales({ podeFechar }: { podeFechar: boolean }) {
  const [endereco, setEndereco] = useSearchParams()
  const pedido = endereco.get('mes') ?? ''
  const mes = ehMes(pedido) ? pedido : mesDe(hojeLocal())
  const busca = useBusca(() => buscarMes(mes), mes, true, 'Não foi possível carregar os vales do mês.')

  // Ajustes e dias digitados ficam aqui, e não na tabela: sobrevivem à nova busca depois de uma recusa
  const [guardado, setGuardado] = useState<{ mes: string; linhas: Record<number, Digitado> }>({ mes, linhas: {} })
  const digitados = guardado.mes === mes ? guardado.linhas : {}
  // Há o que perder: algum campo preenchido, num mês que ainda não foi fechado
  const sujo = !busca.dados?.id && Object.values(digitados).some((d) => d.dias || d.ajuste || d.motivo)
  useAvisoDeSaida(sujo, DESCARTAR)

  // O aviso e o erro são de um mês: ao trocar, somem
  const [retorno, setRetorno] = useState<{ mes: string; aviso?: string; erro?: string }>()
  const atual = retorno?.mes === mes ? retorno : undefined
  const [enviando, setEnviando] = useState(false)

  function mudarMes(novo: string) {
    if (sujo && !window.confirm(DESCARTAR)) return
    setGuardado({ mes: novo, linhas: {} })
    setRetorno(undefined)
    setEndereco({ mes: novo })
  }

  const digitar = (valeId: number, campos: Digitado) => setGuardado({ mes, linhas: { ...digitados, [valeId]: campos } })

  // Uma gravação por vez. Depois dela, o mês é buscado de novo
  async function gravar(acao: () => Promise<unknown>, aviso: string) {
    if (enviando) return
    setEnviando(true)
    setRetorno(undefined)
    try {
      await acao()
      setGuardado({ mes, linhas: {} })
      setRetorno({ mes, aviso })
      busca.recarregar()
    } catch (falha) {
      setRetorno({ mes, erro: falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.' })
      // 409: a tela ficou velha. Busca de novo, mantendo o que foi digitado
      if (falha instanceof ApiError && falha.status === 409) busca.recarregar()
    }
    setEnviando(false)
  }

  const dados = busca.dados
  const referencia = data(mes) // "01/2027"

  return (
    <>
      <Titulo titulo="Vales" subtitulo="Confira o mês, feche e marque o que foi pago." />
      <div className="max-w-xs">
        <SeletorMes valor={mes} aoMudar={mudarMes} />
      </div>

      {atual?.aviso && <Aviso key={atual.aviso} texto={atual.aviso} />}
      <p role="alert" className={`${ERRO} empty:hidden`}>
        {atual?.erro}
      </p>

      {busca.erro ? (
        <Falha mensagem={busca.erro} aoTentar={busca.recarregar} />
      ) : !dados ? (
        <p role="status">Carregando…</p>
      ) : dados.id === null ? (
        <PreviaVales
          key={mes}
          mes={dados}
          digitados={digitados}
          aoDigitar={digitar}
          podeFechar={podeFechar}
          enviando={enviando}
          aoFechar={(itens) => gravar(() => fecharMes(mes, itens), `Mês ${referencia} fechado.`)}
        />
      ) : (
        <MesFechado
          key={mes}
          mes={dados}
          podeFechar={podeFechar}
          enviando={enviando}
          aoPagar={(itens, pagoEm) =>
            gravar(() => marcarPagamento(dados.id!, itens, pagoEm), pagoEm ? 'Pagamento marcado.' : 'Pagamento desmarcado.')
          }
          aoReabrir={() => gravar(() => reabrirMes(dados.id!), `Mês ${referencia} reaberto.`)}
        />
      )}
    </>
  )
}
