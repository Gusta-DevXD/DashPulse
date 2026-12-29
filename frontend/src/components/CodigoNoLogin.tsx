import { useState, type SubmitEvent } from 'react'
import { ApiError } from '../api/api'
import { buscarOpcaoCodigo, mudarOpcaoCodigo, type OpcaoCodigo } from '../api/segundoFator'
import { BOTAO, ERRO, ETIQUETA, FOCO } from '../estilos'
import { useBusca } from '../useBusca'
import Aviso from './Aviso'
import CampoSenha from './CampoSenha'
import CartaoSeguranca from './CartaoSeguranca'
import Falha from './Falha'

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
    if (erro) return (evento.currentTarget.elements.namedItem('senhaDoCodigo') as HTMLElement).focus()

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
        // Outro id: a troca de senha, na mesma tela, também tem uma "senhaAtual"
        id="senhaDoCodigo"
        rotulo="Senha atual, para confirmar"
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

// Se o código é pedido no login (RF45). GESTOR e FUNCIONARIO escolhem
export default function CodigoNoLogin() {
  const { dados, erro, definitivo, carregando, recarregar } = useBusca(buscarOpcaoCodigo, 'segundo-fator')
  // Depois de uma mudança, vale a resposta dela, sem buscar de novo
  const [mudada, setMudada] = useState<OpcaoCodigo>()
  const opcao = mudada ?? dados

  return (
    <CartaoSeguranca
      id="titulo-codigo"
      titulo="Código no login"
      subtitulo="Enviado por e-mail e pedido depois da senha."
      {...(opcao && {
        etiqueta: (
          <span className={`${ETIQUETA} ${opcao.ativo ? 'bg-ok-fraco text-ok' : 'bg-linha text-suave'}`}>
            {opcao.obrigatorio ? 'Sempre pedido' : opcao.ativo ? 'Ligado' : 'Desligado'}
          </span>
        ),
      })}
    >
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
              ? 'No seu perfil, o código não pode ser desligado.'
              : opcao.ativo
                ? 'Quem descobrir a sua senha ainda precisa do código para entrar.'
                : 'Ligue para que só a senha não baste para entrar na sua conta.'}
          </p>
          {opcao.ativo && (
            <p>
              Num aparelho lembrado, o código volta a ser pedido depois de 30 dias. Para esquecer todos antes disso, troque a senha.
            </p>
          )}
          {!opcao.obrigatorio && <Opcao ativo={opcao.ativo} aoMudar={setMudada} />}
        </>
      )}
    </CartaoSeguranca>
  )
}
