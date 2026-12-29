import { useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/api'
import { buscarOpcaoCodigo, mudarOpcaoCodigo, type OpcaoCodigo } from '../api/segundoFator'
import Aviso from '../components/Aviso'
import CampoSenha from '../components/CampoSenha'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { BOTAO, ERRO, FOCO } from '../estilos'
import { useBusca } from '../useBusca'

// Liga ou desliga o código. Pede a senha: uma sessão aberta não basta para tirar a proteção
function Opcao({ ativo, aoMudar }: { ativo: boolean; aoMudar: (opcao: OpcaoCodigo) => void }) {
  const [senha, setSenha] = useState('')
  const [erroSenha, setErroSenha] = useState<string>()
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return

    const erro = senha ? undefined : 'Informe a senha atual.'
    setErroSenha(erro)
    setErroGeral('')
    if (erro) return (evento.currentTarget.elements.namedItem('senhaAtual') as HTMLElement).focus()

    setEnviando(true)
    try {
      const opcao = await mudarOpcaoCodigo(!ativo, senha)
      setSenha('')
      aoMudar(opcao)
    } catch (falha) {
      setErroGeral(falha instanceof ApiError ? falha.message : 'Não foi possível salvar. Tente novamente.')
    }
    setEnviando(false)
  }

  return (
    <form noValidate onSubmit={enviar} className="space-y-5">
      <CampoSenha
        id="senhaAtual"
        rotulo="Senha atual"
        autoComplete="current-password"
        valor={senha}
        aoMudar={setSenha}
        erro={erroSenha}
      />
      <p role="alert" className={`${ERRO} empty:hidden`}>
        {erroGeral}
      </p>
      <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
        {enviando ? 'Salvando…' : ativo ? 'Desligar o código' : 'Ligar o código'}
      </button>
    </form>
  )
}

export default function SegundoFator() {
  const { dados, erro, definitivo, carregando, recarregar } = useBusca(buscarOpcaoCodigo, 'segundo-fator')
  // Depois de uma mudança, vale a resposta dela, sem buscar de novo
  const [mudada, setMudada] = useState<OpcaoCodigo>()
  const opcao = mudada ?? dados

  return (
    <div className="max-w-md space-y-6">
      <Titulo titulo="Segundo fator" subtitulo="Um código enviado por e-mail, pedido depois da senha." />

      <p role="status" className="text-suave empty:hidden">
        {carregando && 'Carregando…'}
      </p>
      {erro && <Falha mensagem={erro} {...(definitivo ? {} : { aoTentar: recarregar })} />}

      {/* A chave recria o aviso a cada mudança, para ele receber o foco de novo */}
      {mudada && <Aviso key={String(mudada.ativo)} texto={mudada.ativo ? 'Código ligado.' : 'Código desligado.'} />}

      {opcao && (
        <>
          <p>
            {opcao.obrigatorio
              ? 'No seu perfil, o código é sempre pedido e não pode ser desligado.'
              : opcao.ativo
                ? 'O código está ligado. Quem descobrir a sua senha ainda precisa do código para entrar.'
                : 'O código está desligado. Ligue para que só a senha não baste para entrar na sua conta.'}
          </p>
          {opcao.ativo && (
            <p>
              Num aparelho lembrado, o código volta a ser pedido depois de 30 dias. Para esquecer todos os aparelhos antes disso,{' '}
              <Link to="/trocar-senha" className={`text-principal underline underline-offset-4 ${FOCO}`}>
                troque a senha
              </Link>
              .
            </p>
          )}
          {!opcao.obrigatorio && <Opcao ativo={opcao.ativo} aoMudar={setMudada} />}
        </>
      )}
    </div>
  )
}
