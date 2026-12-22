import { useRef, useState, type SubmitEvent } from 'react'
import { useSearchParams } from 'react-router'
import { ApiError } from '../api/api'
import { criarMarcacao, excluirMarcacao, listarMarcacoes } from '../api/horas'
import Aviso from '../components/Aviso'
import BotaoExcluir from '../components/BotaoExcluir'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import SeletorColaborador from '../components/SeletorColaborador'
import SeletorMes from '../components/SeletorMes'
import Titulo from '../components/Titulo'
import { BOTAO, CABECALHO, CELULA, ERRO, ETIQUETA, FOCO, TABELA } from '../estilos'
import { data, hojeLocal } from '../formato'
import { validarMarcacao, type CamposMarcacao, type Erros } from '../horasForm'
import { diaDaSemana, ehMes, mesDe, periodoDoMes } from '../tempo'
import { useBusca } from '../useBusca'

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')

// Lançamento manual das batidas do ponto (ADMIN e RH). Corrigir uma batida: exclua e lance de novo
export default function Marcacoes() {
  const [endereco, setEndereco] = useSearchParams()
  const colaborador = endereco.get('colaborador') ?? ''
  // Mês do endereço, só se for completo e válido (o "2026-13" digitado à mão volta ao mês atual)
  const mes = ehMes(endereco.get('mes') ?? '') ? endereco.get('mes')! : mesDe(hojeLocal())
  const mudar = (troca: Record<string, string>) => setEndereco({ colaborador, mes, ...troca }, { replace: true })

  const { de, ate } = periodoDoMes(mes)
  const { dados: marcacoes, erro, recarregar } = useBusca(
    () => listarMarcacoes(Number(colaborador), de, ate),
    `${colaborador}#${mes}`,
    !!colaborador,
    'Não foi possível carregar as marcações.',
  )

  const [campos, setCampos] = useState<CamposMarcacao>({ data: '', hora: '' })
  const [erros, setErros] = useState<Erros<CamposMarcacao>>({})
  const [erroGeral, setErroGeral] = useState('')
  const [aviso, setAviso] = useState('')
  const hora = useRef<HTMLInputElement>(null)
  const [lancada, setLancada] = useState('') // confirmação do lançamento, lida sem tirar o foco do campo

  async function lancar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { erros: novos, dados } = validarMarcacao(campos, hojeLocal())
    setErros(novos)
    setErroGeral('')
    setAviso('')
    setLancada('')
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()
    try {
      await criarMarcacao(Number(colaborador), dados.data, dados.hora)
      setCampos({ data: campos.data, hora: '' }) // o dia fica: o normal é lançar as batidas de um dia seguidas
      setLancada(`Marcação ${dados.hora} lançada.`)
      recarregar()
      hora.current?.focus() // pronto para a próxima batida
    } catch (falha) {
      setErroGeral(mensagemDe(falha))
    }
  }

  async function excluir(id: number) {
    setErroGeral('')
    setAviso('')
    setLancada('')
    try {
      await excluirMarcacao(id)
      setAviso('Marcação excluída.')
      recarregar()
    } catch (falha) {
      setErroGeral(mensagemDe(falha))
    }
  }

  return (
    <>
      <Titulo titulo="Marcações" subtitulo="Batidas do ponto lançadas à mão. Entrada, saída, entrada, saída: o espelho pareia as batidas do dia." />

      <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <SeletorColaborador valor={colaborador} aoMudar={(id) => mudar({ colaborador: id })} />
        <SeletorMes valor={mes} aoMudar={(novo) => mudar({ mes: novo })} />
      </div>

      {colaborador && (
        <>
          <form noValidate onSubmit={lancar} aria-label="Nova marcação" className="grid max-w-2xl items-start gap-4 sm:grid-cols-[1fr_1fr_auto]">
            <Campo id="data" rotulo="Data" erro={erros.data}>
              {(a) => <input {...a} type="date" name="data" max={hojeLocal()} value={campos.data} onChange={(e) => setCampos({ ...campos, data: e.target.value })} />}
            </Campo>
            <Campo id="hora" rotulo="Hora" dica="HH:MM ou só números, como 0800." erro={erros.hora}>
              {(a) => <input ref={hora} {...a} type="text" inputMode="numeric" name="hora" value={campos.hora} onChange={(e) => setCampos({ ...campos, hora: e.target.value })} />}
            </Campo>
            <button type="submit" className={`${BOTAO} ${FOCO} sm:mt-8`}>
              Lançar
            </button>
          </form>

          <p role="alert" className={`${ERRO} empty:hidden`}>
            {erroGeral}
          </p>
          {/* Sempre na página: o leitor de tela anuncia quando o texto muda, sem o foco sair do campo Hora */}
          <p role="status" className="rounded-md border border-principal bg-principal-fraca p-3 empty:hidden">
            {lancada}
          </p>
          {aviso && <Aviso texto={aviso} />}

          {erro ? (
            <Falha mensagem={erro} aoTentar={recarregar} />
          ) : !marcacoes ? (
            <p role="status">Carregando…</p>
          ) : marcacoes.length === 0 ? (
            <p>Nenhuma marcação neste mês.</p>
          ) : (
            <div role="region" aria-label="Marcações do mês" tabIndex={0} className={`${TABELA} ${FOCO}`}>
              <table className="w-full text-left">
                <thead className={CABECALHO}>
                  <tr>
                    <th scope="col" className={`${CELULA} font-medium`}>Data</th>
                    <th scope="col" className={`${CELULA} font-medium`}>Hora</th>
                    <th scope="col" className={`${CELULA} font-medium`}>Origem</th>
                    <th scope="col" className={`${CELULA} font-medium`}><span className="sr-only">Ações</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linha">
                  {marcacoes.map((m) => (
                    <tr key={m.id}>
                      <th scope="row" className={`${CELULA} whitespace-nowrap font-medium tabular-nums`}>
                        {data(m.data)} <span className="font-normal text-suave">{diaDaSemana(m.data)}</span>
                      </th>
                      <td className={`${CELULA} tabular-nums`}>{m.hora}</td>
                      <td className={CELULA}>
                        <span className={`${ETIQUETA} bg-principal-fraca`}>{m.origem === 'MANUAL' ? 'Manual' : 'Relógio'}</span>
                      </td>
                      <td className={`${CELULA} text-right`}>
                        <BotaoExcluir item={`a marcação de ${data(m.data)} às ${m.hora}`} aoConfirmar={() => excluir(m.id)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  )
}
