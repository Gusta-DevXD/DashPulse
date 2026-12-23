import { Link, useLocation, useSearchParams } from 'react-router'
import type { Usuario } from '../api/api'
import { listarEventos } from '../api/eventos'
import Aviso from '../components/Aviso'
import Falha from '../components/Falha'
import SeletorMes from '../components/SeletorMes'
import Titulo from '../components/Titulo'
import { podeMexer } from '../eventoForm'
import { BOTAO, CABECALHO, CELULA, FOCO, TABELA } from '../estilos'
import { data, hojeLocal } from '../formato'
import { diaDaSemana, ehMes, mesDe } from '../tempo'
import { useBusca } from '../useBusca'

// Reuniões do mês. Todos daqui marcam reuniões; só altera quem pode (podeMexer)
export default function Eventos({ usuario }: { usuario: Usuario }) {
  // Aviso deixado pelo formulário ("Reunião criada.")
  const aviso: string | undefined = useLocation().state?.aviso
  const [endereco, setEndereco] = useSearchParams()
  // O mês fica no endereço: o "voltar" do navegador o mantém
  const mes = ehMes(endereco.get('mes') ?? '') ? endereco.get('mes')! : mesDe(hojeLocal())
  const { dados: eventos, erro, recarregar } = useBusca(() => listarEventos(mes), mes, true, 'Não foi possível carregar as reuniões.')

  return (
    <>
      <Titulo id="titulo-eventos" titulo="Reuniões" subtitulo="Reuniões marcadas e quem foi convidado.">
        <Link to="/eventos/nova" className={`${BOTAO} inline-flex items-center ${FOCO}`}>
          Nova reunião
        </Link>
      </Titulo>

      {aviso && <Aviso texto={aviso} />}

      <div className="max-w-xs">
        <SeletorMes valor={mes} aoMudar={(novo) => setEndereco({ mes: novo }, { replace: true })} />
      </div>

      {erro ? (
        <Falha mensagem={erro} aoTentar={recarregar} />
      ) : !eventos ? (
        <p role="status">Carregando…</p>
      ) : eventos.length === 0 ? (
        <p>Nenhuma reunião neste mês.</p>
      ) : (
        // Em tela estreita a tabela rola de lado; o tabIndex deixa rolar pelo teclado
        <div role="region" aria-labelledby="titulo-eventos" tabIndex={0} className={`${TABELA} ${FOCO}`}>
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Data
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Horário
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Reunião
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Convidados
                </th>
                <th scope="col" className={`${CELULA} font-medium`}>
                  Marcada por
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {eventos.map((evento) => (
                <tr key={evento.id}>
                  <td className={`${CELULA} whitespace-nowrap tabular-nums`}>
                    {data(evento.data)} <span className="text-suave">({diaDaSemana(evento.data)})</span>
                  </td>
                  <td className={`${CELULA} whitespace-nowrap tabular-nums`}>
                    {evento.horaInicio} às {evento.horaFim}
                  </td>
                  <th scope="row" className={`${CELULA} font-medium wrap-anywhere`}>
                    {/* Largura mínima: no celular a tabela rola de lado em vez de espremer o título */}
                    <div className="min-w-40">
                      {podeMexer(evento, usuario) ? (
                        <Link to={`/eventos/${evento.id}`} className={`text-principal underline underline-offset-4 ${FOCO}`}>
                          {evento.titulo}
                        </Link>
                      ) : (
                        evento.titulo
                      )}
                      {evento.local && <span className="block font-normal text-suave">{evento.local}</span>}
                    </div>
                  </th>
                  <td className={`${CELULA} wrap-anywhere`}>
                    <div className="min-w-40">{evento.participantes.map((p) => p.nome).join(', ')}</div>
                  </td>
                  <td className={`${CELULA} wrap-anywhere text-suave`}>
                    <div className="min-w-40">{evento.criadoPor.nome}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
