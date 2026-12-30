import { useState } from 'react'
import { ehMes, somarMes } from '../tempo'
import BotaoSeta from './BotaoSeta'
import Campo from './Campo'

// O navegador tem o seletor de mês? O Firefox de computador mostra um campo de texto no lugar
const temSeletorNativo = (() => {
  const campo = document.createElement('input')
  campo.type = 'month'
  return campo.type === 'month'
})()

// Escolha do mês: o campo e os botões de mês anterior e seguinte.
// Só repassa um mês completo; enquanto a pessoa digita, o texto fica guardado aqui
export default function SeletorMes({ valor, aoMudar }: { valor: string; aoMudar: (mes: string) => void }) {
  const [texto, setTexto] = useState(valor)
  const [ultimo, setUltimo] = useState(valor)
  // Quando o mês muda por fora (pelos botões ou pelo endereço), o campo acompanha
  if (valor !== ultimo) {
    setUltimo(valor)
    setTexto(valor)
  }

  function digitar(novo: string) {
    setTexto(novo)
    if (ehMes(novo)) aoMudar(novo)
  }

  return (
    <Campo id="mes" rotulo="Mês" dica={temSeletorNativo ? undefined : 'Ano e mês, como 2026-12.'}>
      {(a) => (
        <div className="flex gap-2">
          <BotaoSeta sentido="anterior" rotulo="Mês anterior" aoClicar={() => aoMudar(somarMes(valor, -1))} />
          {/* Ao sair do campo com um mês incompleto, volta a mostrar o mês escolhido */}
          <input
            {...a}
            type="month"
            value={texto}
            onChange={(e) => digitar(e.target.value)}
            onBlur={() => setTexto(valor)}
            className={`${a.className} min-w-0`}
          />
          <BotaoSeta sentido="seguinte" rotulo="Mês seguinte" aoClicar={() => aoMudar(somarMes(valor, 1))} />
        </div>
      )}
    </Campo>
  )
}
