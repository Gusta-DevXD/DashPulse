import { useState, type SubmitEvent } from 'react'
import { ApiError } from '../api/api'
import { criarAjuste, definirInicioDoBanco, excluirAjuste, listarAjustes, listarHorarios, ligarHorario } from '../api/horas'
import { BOTAO, BOTAO_SECUNDARIO, CABECALHO, CELULA, ERRO, FOCO, TABELA } from '../estilos'
import { data, hojeLocal } from '../formato'
import { validarAjuste, type CamposAjuste, type Erros } from '../horasForm'
import { saldoHhmm } from '../tempo'
import { useBusca } from '../useBusca'
import Aviso from './Aviso'
import BotaoExcluir from './BotaoExcluir'
import Campo from './Campo'
import Falha from './Falha'

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')
const AJUSTE_VAZIO: CamposAjuste = { data: '', sinal: 'credito', tempo: '', tipo: 'AJUSTE', motivo: '' }

type Props = {
  colaboradorId: number
  horarioId: number | undefined // o horário atual, quando o espelho conseguiu carregar
  desde: string | undefined // o início atual do banco, quando ele carregou
  aoMudar: () => void // pede ao pai que recarregue o espelho e o banco
}

// Configuração do ponto de um colaborador (ADMIN e RH): o horário, o início do banco e os lançamentos manuais
export default function PontoDoColaborador({ colaboradorId, horarioId, desde, aoMudar }: Props) {
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [horario, setHorario] = useState<string | undefined>() // undefined: mostra o atual
  const [inicio, setInicio] = useState<string | undefined>()
  const [ajuste, setAjuste] = useState<CamposAjuste>(AJUSTE_VAZIO)
  const [errosAjuste, setErrosAjuste] = useState<Erros<CamposAjuste>>({})
  const [erroInicio, setErroInicio] = useState<string>()

  const horarios = useBusca(listarHorarios, 'horarios', true, 'Não foi possível carregar os horários.')
  const ajustes = useBusca(() => listarAjustes(colaboradorId), String(colaboradorId), true, 'Não foi possível carregar os lançamentos.')

  // Roda uma gravação: mostra o aviso ou a recusa da API
  async function gravar(acao: () => Promise<unknown>, sucesso: string) {
    setErro('')
    setAviso('')
    try {
      await acao()
      setAviso(sucesso)
      aoMudar()
      return true
    } catch (falha) {
      setErro(mensagemDe(falha))
      return false
    }
  }

  const horarioMostrado = horario ?? (horarioId ? String(horarioId) : '')
  const inicioMostrado = inicio ?? desde ?? ''

  // Cada escolha é um formulário pequeno: o Enter salva, e o nome do botão diz o que ele salva
  function salvarHorario(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    gravar(() => ligarHorario(colaboradorId, horarioMostrado ? Number(horarioMostrado) : null), 'Horário atualizado.')
  }

  function salvarInicio(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    // Sem data: o erro fica no próprio campo, que recebe o foco
    if (!inicioMostrado) {
      setErroInicio('Informe a data de início.')
      return (evento.currentTarget.elements.namedItem('inicio') as HTMLElement).focus()
    }
    setErroInicio(undefined)
    gravar(() => definirInicioDoBanco(colaboradorId, inicioMostrado), 'Início atualizado.')
  }

  async function lancar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { erros, dados } = validarAjuste(ajuste, hojeLocal())
    setErrosAjuste(erros)
    const primeiro = Object.keys(erros)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()
    if (await gravar(() => criarAjuste(colaboradorId, dados), 'Lançamento feito.')) {
      setAjuste(AJUSTE_VAZIO)
      ajustes.recarregar()
    }
  }

  return (
    <section aria-labelledby="ponto-config" className="space-y-6 border-t border-linha pt-6">
      <h2 id="ponto-config" className="text-xl font-semibold">
        Ponto deste colaborador
      </h2>

      <p role="alert" className={`${ERRO} empty:hidden`}>
        {erro}
      </p>
      {aviso && <Aviso texto={aviso} />}

      {/* O botão fica abaixo do campo: ao lado, numa coluna estreita, o rótulo quebraria e desalinharia */}
      <div className="grid gap-6 sm:grid-cols-2">
        <form noValidate onSubmit={salvarHorario} className="space-y-3">
          <Campo id="horario" rotulo="Horário de trabalho" dica={horarios.erro}>
            {(a) => (
              <select {...a} className={`${a.className} cursor-pointer`} value={horarioMostrado} onChange={(e) => setHorario(e.target.value)}>
                <option value="">Sem horário</option>
                {horarios.dados?.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.nome}
                  </option>
                ))}
              </select>
            )}
          </Campo>
          <button type="submit" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            Salvar horário
          </button>
        </form>

        <form noValidate onSubmit={salvarInicio} className="space-y-3">
          <Campo id="inicio" rotulo="Início do banco de horas" dica="Só os dias a partir daqui entram no saldo." erro={erroInicio}>
            {(a) => <input {...a} type="date" name="inicio" max={hojeLocal()} value={inicioMostrado} onChange={(e) => setInicio(e.target.value)} />}
          </Campo>
          <button type="submit" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
            Salvar início
          </button>
        </form>
      </div>

      <div className="space-y-4">
        <h3 className="text-lg font-semibold">Lançamentos no banco de horas</h3>
        <p className="text-sm text-suave">
          O saldo inicial é o que o colaborador já tinha quando o controle começou (só um). Os ajustes corrigem, pagam ou descontam horas.
        </p>

        <form noValidate onSubmit={lancar} aria-label="Novo lançamento" className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Campo id="aj-tipo" rotulo="Tipo">
            {(a) => (
              <select {...a} className={`${a.className} cursor-pointer`} value={ajuste.tipo} onChange={(e) => setAjuste({ ...ajuste, tipo: e.target.value as CamposAjuste['tipo'] })}>
                <option value="AJUSTE">Ajuste</option>
                <option value="SALDO_INICIAL">Saldo inicial</option>
              </select>
            )}
          </Campo>
          <Campo id="data" rotulo="Data" erro={errosAjuste.data}>
            {(a) => <input {...a} type="date" name="data" max={hojeLocal()} value={ajuste.data} onChange={(e) => setAjuste({ ...ajuste, data: e.target.value })} />}
          </Campo>
          <Campo id="aj-sinal" rotulo="Crédito ou débito">
            {(a) => (
              <select {...a} className={`${a.className} cursor-pointer`} value={ajuste.sinal} onChange={(e) => setAjuste({ ...ajuste, sinal: e.target.value as CamposAjuste['sinal'] })}>
                <option value="credito">Crédito (soma)</option>
                <option value="debito">Débito (desconta)</option>
              </select>
            )}
          </Campo>
          <Campo id="tempo" rotulo="Tempo" dica="HH:MM ou só números, como 0130. Até 24:00." erro={errosAjuste.tempo}>
            {(a) => <input {...a} type="text" inputMode="numeric" name="tempo" value={ajuste.tempo} onChange={(e) => setAjuste({ ...ajuste, tempo: e.target.value })} />}
          </Campo>
          <div className="sm:col-span-2">
            <Campo id="motivo" rotulo="Motivo" erro={errosAjuste.motivo}>
              {(a) => <input {...a} type="text" name="motivo" maxLength={200} value={ajuste.motivo} onChange={(e) => setAjuste({ ...ajuste, motivo: e.target.value })} />}
            </Campo>
          </div>
          <button type="submit" className={`${BOTAO} ${FOCO} w-fit`}>
            Lançar
          </button>
        </form>

        {ajustes.erro ? (
          <Falha mensagem={ajustes.erro} aoTentar={ajustes.recarregar} />
        ) : !ajustes.dados ? (
          <p role="status">Carregando…</p>
        ) : ajustes.dados.length === 0 ? (
          <p>Nenhum lançamento.</p>
        ) : (
          <div role="region" aria-label="Lançamentos" tabIndex={0} className={`${TABELA} ${FOCO}`}>
            <table className="w-full text-left">
              <thead className={CABECALHO}>
                <tr>
                  <th scope="col" className={`${CELULA} font-medium`}>Data</th>
                  <th scope="col" className={`${CELULA} font-medium`}>Tipo</th>
                  <th scope="col" className={`${CELULA} font-medium`}>Tempo</th>
                  <th scope="col" className={`${CELULA} font-medium`}>Motivo</th>
                  <th scope="col" className={`${CELULA} font-medium`}><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {ajustes.dados.map((l) => (
                  <tr key={l.id}>
                    <th scope="row" className={`${CELULA} whitespace-nowrap font-medium tabular-nums`}>{data(l.data)}</th>
                    <td className={CELULA}>{l.tipo === 'SALDO_INICIAL' ? 'Saldo inicial' : 'Ajuste'}</td>
                    <td className={`${CELULA} tabular-nums`}>{saldoHhmm(l.minutos)}</td>
                    <td className={`${CELULA} wrap-anywhere text-suave`}>{l.motivo}</td>
                    <td className={`${CELULA} text-right`}>
                      <BotaoExcluir
                        item={`o lançamento de ${data(l.data)}`}
                        aoConfirmar={async () => {
                          if (await gravar(() => excluirAjuste(l.id), 'Lançamento excluído.')) ajustes.recarregar()
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
