import { Link, useLocation } from 'react-router'
import { listarHorarios } from '../api/horas'
import Aviso from '../components/Aviso'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { BOTAO, CABECALHO, CELULA, FOCO, TABELA } from '../estilos'
import { DIAS_DO_HORARIO, NOMES_DOS_DIAS } from '../horasForm'
import { hhmm } from '../tempo'
import { useBusca } from '../useBusca'

// Horários de trabalho: a jornada de cada dia da semana. Quem tem o horário ligado é calculado por ele
export default function Horarios() {
  const aviso: string | undefined = useLocation().state?.aviso
  const { dados: horarios, erro, recarregar } = useBusca(listarHorarios, 'horarios', true, 'Não foi possível carregar os horários.')

  return (
    <>
      <Titulo id="titulo-horarios" titulo="Horários" subtitulo="A jornada de cada dia da semana. O saldo do espelho compara o que foi trabalhado com ela.">
        <Link to="/horarios/novo" className={`${BOTAO} inline-flex items-center ${FOCO}`}>
          Novo horário
        </Link>
      </Titulo>

      {aviso && <Aviso texto={aviso} />}

      {erro ? (
        <Falha mensagem={erro} aoTentar={recarregar} />
      ) : !horarios ? (
        <p role="status">Carregando…</p>
      ) : horarios.length === 0 ? (
        <p>Nenhum horário cadastrado.</p>
      ) : (
        <div role="region" aria-labelledby="titulo-horarios" tabIndex={0} className={`${TABELA} ${FOCO}`}>
          <table className="w-full text-left">
            <thead className={CABECALHO}>
              <tr>
                <th scope="col" className={`${CELULA} font-medium`}>Nome</th>
                {DIAS_DO_HORARIO.map((dia) => (
                  <th key={dia} scope="col" className={`${CELULA} font-medium`}>
                    {/* Vê-se a abreviação; o leitor de tela lê o nome inteiro */}
                    <span aria-hidden="true">{NOMES_DOS_DIAS[dia].slice(0, 3)}</span>
                    <span className="sr-only">{NOMES_DOS_DIAS[dia]}</span>
                  </th>
                ))}
                <th scope="col" className={`${CELULA} font-medium`}>Colaboradores</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linha">
              {horarios.map((h) => (
                <tr key={h.id}>
                  <th scope="row" className={`${CELULA} font-medium wrap-anywhere`}>
                    <Link to={`/horarios/${h.id}`} className={`text-principal underline underline-offset-4 ${FOCO}`}>
                      {h.nome}
                    </Link>
                  </th>
                  {DIAS_DO_HORARIO.map((dia) => (
                    <td key={dia} className={`${CELULA} tabular-nums`}>{h[dia] === 0 ? <span className="text-suave">folga</span> : hhmm(h[dia])}</td>
                  ))}
                  <td className={`${CELULA} tabular-nums`}>{h.emUso}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
