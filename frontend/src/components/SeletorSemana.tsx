import { BOTAO_SECUNDARIO, FOCO } from '../estilos'
import { hojeLocal } from '../formato'
import { domingoDe, somarDias } from '../tempo'
import BotaoSeta from './BotaoSeta'

// Escolha da semana, sempre pelo domingo dela
export default function SeletorSemana({ domingo, aoMudar }: { domingo: string; aoMudar: (domingo: string) => void }) {
  return (
    <div className="flex gap-2">
      <BotaoSeta sentido="anterior" rotulo="Semana anterior" aoClicar={() => aoMudar(somarDias(domingo, -7))} />
      <button type="button" onClick={() => aoMudar(domingoDe(hojeLocal()))} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
        Esta semana
      </button>
      <BotaoSeta sentido="seguinte" rotulo="Semana seguinte" aoClicar={() => aoMudar(somarDias(domingo, 7))} />
    </div>
  )
}
