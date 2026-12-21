import { useState, type SubmitEvent } from 'react'
import { ApiError } from '../api/api'
import { criarFeriado, excluirFeriado, listarFeriados } from '../api/horas'
import Aviso from '../components/Aviso'
import BotaoExcluir from '../components/BotaoExcluir'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { BOTAO, CABECALHO, CELULA, ERRO, FOCO, TABELA } from '../estilos'
import { data, hojeLocal } from '../formato'
import { validarFeriado, type CamposFeriado, type Erros } from '../horasForm'
import { diaDaSemana } from '../tempo'
import { useBusca } from '../useBusca'

// Do ano passado até daqui a dois: o suficiente para planejar
const ANO_ATUAL = Number(hojeLocal().slice(0, 4))
const ANOS = [ANO_ATUAL - 1, ANO_ATUAL, ANO_ATUAL + 1, ANO_ATUAL + 2]

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')

// Feriados: nesses dias a carga é zero. O GESTOR consulta; ADMIN e RH alteram
export default function Feriados({ podeAlterar }: { podeAlterar: boolean }) {
  const [ano, setAno] = useState(ANO_ATUAL)
  const { dados: feriados, erro, recarregar } = useBusca(() => listarFeriados(ano), String(ano), true, 'Não foi possível carregar os feriados.')

  const [campos, setCampos] = useState<CamposFeriado>({ data: '', nome: '' })
  const [erros, setErros] = useState<Erros<CamposFeriado>>({})
  const [erroGeral, setErroGeral] = useState('')
  const [aviso, setAviso] = useState('')

  async function lancar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { erros: novos, dados } = validarFeriado(campos)
    setErros(novos)
    setErroGeral('')
    setAviso('')
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()
    try {
      await criarFeriado(dados)
      setCampos({ data: '', nome: '' })
      setAviso('Feriado criado.')
      // Se o feriado é de outro ano, a lista passa para ele
      const anoDoFeriado = Number(dados.data.slice(0, 4))
      if (anoDoFeriado !== ano && ANOS.includes(anoDoFeriado)) setAno(anoDoFeriado)
      else recarregar()
    } catch (falha) {
      setErroGeral(mensagemDe(falha)) // data repetida e outras recusas vêm com a mensagem da API
    }
  }

  async function excluir(id: number) {
    setErroGeral('')
    setAviso('')
    try {
      await excluirFeriado(id)
      setAviso('Feriado excluído.')
      recarregar()
    } catch (falha) {
      setErroGeral(mensagemDe(falha))
    }
  }

  return (
    <>
      <Titulo titulo="Feriados" subtitulo="Dias sem carga de trabalho no espelho de ponto." />

      <div className="max-w-xs">
        <Campo id="ano" rotulo="Ano">
          {(a) => (
            <select {...a} className={`${a.className} cursor-pointer`} value={ano} onChange={(e) => setAno(Number(e.target.value))}>
              {ANOS.map((valor) => (
                <option key={valor} value={valor}>
                  {valor}
                </option>
              ))}
            </select>
          )}
        </Campo>
      </div>

      {podeAlterar && (
        <form noValidate onSubmit={lancar} aria-label="Novo feriado" className="grid max-w-2xl items-start gap-4 sm:grid-cols-[1fr_2fr_auto]">
          <Campo id="data" rotulo="Data" erro={erros.data}>
            {(a) => <input {...a} type="date" name="data" value={campos.data} onChange={(e) => setCampos({ ...campos, data: e.target.value })} />}
          </Campo>
          <Campo id="nome" rotulo="Nome" erro={erros.nome}>
            {(a) => <input {...a} type="text" name="nome" maxLength={100} value={campos.nome} onChange={(e) => setCampos({ ...campos, nome: e.target.value })} />}
          </Campo>
          <button type="submit" className={`${BOTAO} ${FOCO} sm:mt-8`}>
            Adicionar
          </button>
        </form>
      )}

      <p role="alert" className={`${ERRO} empty:hidden`}>
        {erroGeral}
      </p>
      {aviso && <Aviso texto={aviso} />}

      {erro ? (
        <Falha mensagem={erro} aoTentar={recarregar} />
      ) : !feriados ? (
        <p role="status">Carregando…</p>
      ) : feriados.length === 0 ? (
        <p>Nenhum feriado cadastrado em {ano}.</p>
      ) : (
        <div role="region" aria-label={`Feriados de ${ano}`} tabIndex={0} className={`${TABELA} ${FOCO}`}>
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={`${CELULA} font-medium`}>Data</th>
                <th scope="col" className={`${CELULA} font-medium`}>Nome</th>
                {podeAlterar && <th scope="col" className={`${CELULA} font-medium`}><span className="sr-only">Ações</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {feriados.map((f) => (
                <tr key={f.id}>
                  <th scope="row" className={`${CELULA} whitespace-nowrap font-medium tabular-nums`}>
                    {data(f.data)} <span className="font-normal text-suave">{diaDaSemana(f.data)}</span>
                  </th>
                  <td className={`${CELULA} wrap-anywhere`}>{f.nome}</td>
                  {podeAlterar && (
                    <td className={`${CELULA} text-right`}>
                      <BotaoExcluir item={`o feriado ${f.nome}`} aoConfirmar={() => excluir(f.id)} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
