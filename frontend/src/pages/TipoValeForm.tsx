import { useCallback, useEffect, useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/api'
import { buscarTipoVale, criarTipoVale, editarTipoVale, excluirTipoVale, type BaseVale } from '../api/vales'
import BotaoExcluir from '../components/BotaoExcluir'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import { BOTAO, BOTAO_SECUNDARIO, ERRO, FOCO } from '../estilos'
import { camposDoTipo, TIPO_VAZIO, validarTipoVale, type CamposTipoVale } from '../valeForm'

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')
const OPCAO = 'flex min-h-11 cursor-pointer items-center gap-3'

// Cria (/tipos-vale/novo) ou edita e exclui (/tipos-vale/:id)
export default function TipoValeForm() {
  const { id } = useParams()
  const navegar = useNavigate()
  // null: ainda carregando o tipo que será editado
  const [campos, setCampos] = useState<CamposTipoVale | null>(id ? null : TIPO_VAZIO)
  const [falhaAoCarregar, setFalhaAoCarregar] = useState('')
  const [erros, setErros] = useState<ReturnType<typeof validarTipoVale>['erros']>({})
  const [erroGeral, setErroGeral] = useState('')
  const [enviando, setEnviando] = useState(false)

  const carregar = useCallback(() => {
    if (!id) return
    buscarTipoVale(id).then(
      (tipo) => setCampos(camposDoTipo(tipo)),
      (falha) => setFalhaAoCarregar(mensagemDe(falha)),
    )
  }, [id])

  useEffect(carregar, [carregar])

  // Grava ou exclui e volta para a lista, que mostra o aviso
  async function concluir(acao: () => Promise<unknown>, aviso: string) {
    if (enviando) return
    setEnviando(true)
    setErroGeral('')
    try {
      await acao()
      navegar('/tipos-vale', { state: { aviso } })
    } catch (falha) {
      // Nome repetido, tipo em uso e outras recusas vêm com a mensagem da API
      setErroGeral(mensagemDe(falha))
      setEnviando(false)
    }
  }

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const { erros: novos, dados } = validarTipoVale(campos!)
    setErros(novos)
    setErroGeral('')

    // O foco vai para o primeiro campo com problema
    const primeiro = Object.keys(novos)[0]
    if (primeiro) return (evento.currentTarget.elements.namedItem(primeiro) as HTMLElement).focus()

    concluir(() => (id ? editarTipoVale(id, dados) : criarTipoVale(dados)), id ? 'Tipo de vale atualizado.' : 'Tipo de vale criado.')
  }

  const mudar = (novos: Partial<CamposTipoVale>) => setCampos((atuais) => ({ ...atuais!, ...novos }))

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl font-semibold">{id ? 'Editar tipo de vale' : 'Novo tipo de vale'}</h1>

      {falhaAoCarregar ? (
        <Falha
          mensagem={falhaAoCarregar}
          aoTentar={() => {
            setFalhaAoCarregar('')
            carregar()
          }}
        />
      ) : !campos ? (
        <p role="status">Carregando…</p>
      ) : (
        <form noValidate onSubmit={enviar} className="space-y-5">
          <Campo id="nome" rotulo="Nome" erro={erros.nome}>
            {(a) => <input {...a} name="nome" value={campos.nome} onChange={(e) => mudar({ nome: e.target.value })} />}
          </Campo>
          <Campo id="base" rotulo="O valor é" dica="Por dia: multiplicado pelos dias de trabalho. Por mês: sempre o valor cheio.">
            {(a) => (
              <select {...a} className={`${a.className} cursor-pointer`} value={campos.base} onChange={(e) => mudar({ base: e.target.value as BaseVale })}>
                <option value="DIARIO">Por dia</option>
                <option value="MENSAL">Por mês</option>
              </select>
            )}
          </Campo>
          <Campo id="valor" rotulo="Valor padrão" dica="Em reais, como 11,00. É só a sugestão: cada colaborador tem o seu valor." erro={erros.valor}>
            {(a) => <input {...a} name="valor" inputMode="decimal" value={campos.valor} onChange={(e) => mudar({ valor: e.target.value })} />}
          </Campo>
          <div>
            {campos.base === 'DIARIO' && (
              <label className={OPCAO}>
                <input type="checkbox" className={`size-5 ${FOCO}`} checked={campos.descontaFaltas} onChange={(e) => mudar({ descontaFaltas: e.target.checked })} />
                Descontar as faltas, até as justificadas
              </label>
            )}
            <label className={OPCAO}>
              <input type="checkbox" className={`size-5 ${FOCO}`} checked={campos.ativo} onChange={(e) => mudar({ ativo: e.target.checked })} />
              Ativo
            </label>
            <p className="text-sm text-suave">Desativado, não entra em novos cadastros. Quem já recebe continua recebendo até o vale ser encerrado.</p>
          </div>

          <p role="alert" className={`${ERRO} empty:hidden`}>
            {erroGeral}
          </p>

          <div className="flex flex-wrap gap-3">
            <button type="submit" aria-disabled={enviando} className={`${BOTAO} ${FOCO}`}>
              {enviando ? 'Salvando…' : 'Salvar'}
            </button>
            <Link to="/tipos-vale" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
              Cancelar
            </Link>
          </div>
        </form>
      )}

      {id && campos && (
        <div className="border-t border-linha pt-6">
          <BotaoExcluir item="este tipo de vale" aoConfirmar={() => concluir(() => excluirTipoVale(id), 'Tipo de vale excluído.')} />
        </div>
      )}
    </div>
  )
}
