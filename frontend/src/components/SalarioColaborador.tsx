import { useState, type SubmitEvent } from 'react'
import { ApiError } from '../api/api'
import { alterarSalario, type Colaborador } from '../api/colaboradores'
import { BOTAO, ERRO, FOCO } from '../estilos'
import { dinheiro, lerDinheiro } from '../formato'
import Aviso from './Aviso'
import Campo from './Campo'

// Muda só o salário. O próprio salário é recusado pela API, com a mensagem mostrada aqui
export default function SalarioColaborador({ pessoa }: { pessoa: Colaborador }) {
  const [atual, setAtual] = useState(pessoa.salario!) // quem abre esta tela sempre recebe o salário
  const [digitado, setDigitado] = useState('')
  const [erro, setErro] = useState('')
  const [erroGeral, setErroGeral] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)
  const estagio = pessoa.tipoContrato === 'ESTAGIO' // no estágio, é a bolsa

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    const formulario = evento.currentTarget
    const salario = lerDinheiro(digitado)
    setErro(salario === null ? 'Informe um valor maior que zero, como 3.500,00.' : '')
    setErroGeral('')
    setAviso('')
    if (salario === null) return (formulario.elements.namedItem('salario') as HTMLElement).focus()

    setEnviando(true)
    try {
      setAtual((await alterarSalario(String(pessoa.id), salario)).salario!)
      setDigitado('')
      setAviso(estagio ? 'Bolsa atualizada.' : 'Salário atualizado.')
    } catch (falha) {
      setErroGeral(falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')
    }
    setEnviando(false)
  }

  return (
    <section aria-labelledby="titulo-salario" className="space-y-4 border-t border-linha pt-6">
      <h2 id="titulo-salario" className="text-xl font-semibold">
        {estagio ? 'Bolsa' : 'Salário'}
      </h2>
      {aviso && <Aviso texto={aviso} />}
      <p>Valor atual: {dinheiro(atual)}</p>
      <form onSubmit={enviar} noValidate className="space-y-4">
        <Campo id="salario" rotulo="Novo valor" dica="Em reais, como 3.500,00." erro={erro}>
          {(a) => <input {...a} name="salario" value={digitado} onChange={(e) => setDigitado(e.target.value)} inputMode="decimal" />}
        </Campo>
        <p role="alert" className={`${ERRO} empty:hidden`}>
          {erroGeral}
        </p>
        <button type="submit" disabled={enviando} className={`${BOTAO} ${FOCO}`}>
          {enviando ? 'Salvando…' : 'Salvar'}
        </button>
      </form>
    </section>
  )
}
