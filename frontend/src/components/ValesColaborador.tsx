import { useState, type SubmitEvent } from 'react'
import { ApiError } from '../api/api'
import { criarVale, editarVale, excluirVale, listarHistoricoVales, listarTiposVale, listarVales, type Vale } from '../api/vales'
import { BOTAO, BOTAO_SECUNDARIO, CABECALHO, CELULA, ERRO, FOCO, TABELA } from '../estilos'
import { contaDoItem } from '../fechamento'
import { data, dinheiro } from '../formato'
import { useBusca } from '../useBusca'
import { BASES, camposDoVale, VALE_VAZIO, validarVale, valorDigitado, type CamposVale } from '../valeForm'
import Aviso from './Aviso'
import BotaoExcluir from './BotaoExcluir'
import Campo from './Campo'
import Falha from './Falha'

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')
const COLUNA = `${CELULA} font-medium`

const periodoDoVale = ({ inicio, fim }: Vale) => (fim ? `${data(inicio)} a ${data(fim)}` : `Desde ${data(inicio)}`)

// Os vales de um colaborador e o histórico dos meses fechados (ADMIN, RH e FINANCEIRO)
export default function ValesColaborador({ colaboradorId }: { colaboradorId: string }) {
  const vales = useBusca(() => listarVales(colaboradorId), colaboradorId, true, 'Não foi possível carregar os vales.')
  const tipos = useBusca(listarTiposVale, 'tipos', true, 'Não foi possível carregar os tipos de vale.')
  const historico = useBusca(() => listarHistoricoVales(colaboradorId), colaboradorId, true, 'Não foi possível carregar o histórico.')

  // undefined: formulário fechado; null: vale novo; um vale: edição dele
  const [editando, setEditando] = useState<Vale | null | undefined>()
  const [campos, setCampos] = useState<CamposVale>(VALE_VAZIO)
  const [erros, setErros] = useState<ReturnType<typeof validarVale>['erros']>({})
  const [erroGeral, setErroGeral] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)

  function abrir(vale: Vale | null) {
    setEditando(vale)
    setCampos(vale ? camposDoVale(vale) : VALE_VAZIO)
    setErros({})
    setErroGeral('')
    setAviso('')
  }

  // Uma gravação por vez. As recusas vêm com a mensagem da API
  async function gravar(acao: () => Promise<unknown>, sucesso: string) {
    if (enviando) return
    setEnviando(true)
    setErroGeral('')
    setAviso('')
    try {
      await acao()
      setEditando(undefined)
      setAviso(sucesso)
      vales.recarregar()
    } catch (falha) {
      setErroGeral(mensagemDe(falha))
    }
    setEnviando(false)
  }

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { erros: novos, dados } = validarVale(campos)
    setErros(novos)
    setErroGeral('')
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()

    const { tipoId, ...resto } = dados
    if (editando) gravar(() => editarVale(editando.id, resto), 'Vale atualizado.')
    else gravar(() => criarVale({ colaboradorId: Number(colaboradorId), tipoId, ...resto }), 'Vale adicionado.')
  }

  // Escolher o tipo já sugere o valor padrão dele
  function escolherTipo(tipoId: string) {
    const tipo = tipos.dados?.find((t) => String(t.id) === tipoId)
    setCampos({ ...campos, tipoId, valor: tipo ? valorDigitado(tipo.valorPadrao) : campos.valor })
  }

  const ativos = tipos.dados?.filter((t) => t.ativo)
  const travado = !!editando?.fechado

  return (
    <section aria-labelledby="titulo-vales" className="space-y-4 border-t border-linha pt-6">
      <h2 id="titulo-vales" className="text-xl font-semibold">
        Vales
      </h2>
      {aviso && <Aviso texto={aviso} />}
      <p role="alert" className={`${ERRO} empty:hidden`}>
        {erroGeral}
      </p>

      {vales.erro ? (
        <Falha mensagem={vales.erro} aoTentar={vales.recarregar} />
      ) : !vales.dados ? (
        <p role="status">Carregando…</p>
      ) : vales.dados.length === 0 ? (
        <p>Nenhum vale cadastrado.</p>
      ) : (
        <div role="region" aria-labelledby="titulo-vales" tabIndex={0} className={`${TABELA} ${FOCO}`}>
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={COLUNA}>Vale</th>
                <th scope="col" className={`${COLUNA} hidden sm:table-cell`}>Período</th>
                <th scope="col" className={COLUNA}><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {vales.dados.map((vale) => (
                <tr key={vale.id}>
                  <th scope="row" className={`${COLUNA} min-w-32 wrap-anywhere`}>
                    {vale.tipoNome}
                    <span className="block text-sm font-normal tabular-nums text-suave">
                      {dinheiro(vale.valor)} {BASES[vale.base]}
                    </span>
                    {/* No celular, o período vem abaixo do nome */}
                    <span className="block text-sm font-normal tabular-nums sm:hidden">{periodoDoVale(vale)}</span>
                  </th>
                  <td className={`${CELULA} hidden tabular-nums sm:table-cell`}>{periodoDoVale(vale)}</td>
                  <td className={CELULA}>
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => abrir(vale)}
                        aria-label={`Editar ${vale.tipoNome} desde ${data(vale.inicio)}`}
                        className={`${BOTAO_SECUNDARIO} ${FOCO}`}
                      >
                        Editar
                      </button>
                      {/* Já entrou num mês fechado: a API recusaria. Para parar de pagar, informa-se o fim */}
                      {!vale.fechado && (
                        <BotaoExcluir
                          item={`${vale.tipoNome} desde ${data(vale.inicio)}`}
                          aoConfirmar={() => gravar(() => excluirVale(vale.id), 'Vale excluído.')}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editando === undefined ? (
        <button type="button" onClick={() => abrir(null)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
          Adicionar vale
        </button>
      ) : (
        // A key recria os campos ao trocar de vale: o autoFocus leva o foco ao formulário
        <form key={editando?.id ?? 'novo'} noValidate onSubmit={enviar} aria-label={editando ? `Editar ${editando.tipoNome}` : 'Novo vale'} className="space-y-4">
          {editando ? (
            <p className="font-medium">
              {editando.tipoNome}
              {travado && (
                <span className="block text-sm font-normal text-suave">
                  Este vale já entrou num mês fechado: só o fim pode mudar. Para outro valor, encerre este e adicione um novo.
                </span>
              )}
            </p>
          ) : (
            <Campo id="vale-tipo" rotulo="Tipo de vale" erro={erros.tipoId ?? tipos.erro} dica={ativos?.length === 0 ? 'Cadastre antes um tipo em Tipos de vale.' : undefined}>
              {(a) => (
                <select {...a} name="tipoId" autoFocus className={`${a.className} cursor-pointer`} value={campos.tipoId} onChange={(e) => escolherTipo(e.target.value)}>
                  <option value="">Escolha o tipo</option>
                  {ativos?.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome} ({BASES[t.base]})
                    </option>
                  ))}
                </select>
              )}
            </Campo>
          )}
          <div className="grid items-start gap-4 sm:grid-cols-3">
            <Campo id="vale-valor" rotulo="Valor" dica="Em reais, como 11,00." erro={erros.valor}>
              {(a) => (
                <input {...a} name="valor" inputMode="decimal" autoFocus={!!editando && !travado} readOnly={travado} value={campos.valor} onChange={(e) => setCampos({ ...campos, valor: e.target.value })} />
              )}
            </Campo>
            <Campo id="vale-inicio" rotulo="Início" erro={erros.inicio}>
              {(a) => <input {...a} type="date" name="inicio" readOnly={travado} value={campos.inicio} onChange={(e) => setCampos({ ...campos, inicio: e.target.value })} />}
            </Campo>
            <Campo id="vale-fim" rotulo="Fim (opcional)" dica="Último dia com o vale." erro={erros.fim}>
              {(a) => <input {...a} type="date" name="fim" autoFocus={travado} value={campos.fim} onChange={(e) => setCampos({ ...campos, fim: e.target.value })} />}
            </Campo>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
              {enviando ? 'Salvando…' : 'Salvar vale'}
            </button>
            <button type="button" onClick={() => setEditando(undefined)} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      <h3 id="titulo-historico-vales" className="text-lg font-semibold">
        Meses fechados
      </h3>
      {historico.erro ? (
        <Falha mensagem={historico.erro} aoTentar={historico.recarregar} />
      ) : !historico.dados ? (
        <p role="status">Carregando…</p>
      ) : historico.dados.length === 0 ? (
        <p>Nenhum mês fechado.</p>
      ) : (
        <div role="region" aria-labelledby="titulo-historico-vales" tabIndex={0} className={`${TABELA} ${FOCO}`}>
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={COLUNA}>Mês</th>
                <th scope="col" className={COLUNA}>Vale</th>
                <th scope="col" className={`${COLUNA} hidden text-right sm:table-cell`}>Total</th>
                <th scope="col" className={`${COLUNA} hidden sm:table-cell`}>Pagamento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {historico.dados.map((item) => (
                <tr key={item.id}>
                  <th scope="row" className={`${COLUNA} tabular-nums`}>{data(item.mes)}</th>
                  <td className={`${CELULA} min-w-32 wrap-anywhere`}>
                    {item.tipoNome}
                    {/* A conta do total: dias, faltas e ajuste */}
                    <span className="block text-sm tabular-nums text-suave">{contaDoItem(item)}</span>
                    {/* No celular, o total e o pagamento vêm aqui */}
                    <span className="mt-1 block tabular-nums sm:hidden">
                      {dinheiro(item.total)} <span className="text-sm text-suave">· {item.pagoEm ? `pago em ${data(item.pagoEm)}` : 'não pago'}</span>
                    </span>
                  </td>
                  <td className={`${CELULA} hidden text-right whitespace-nowrap tabular-nums sm:table-cell`}>{dinheiro(item.total)}</td>
                  <td className={`${CELULA} hidden whitespace-nowrap tabular-nums sm:table-cell`}>{item.pagoEm ? data(item.pagoEm) : 'Não pago'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
