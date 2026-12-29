import { useState, type SubmitEvent } from 'react'
import { baixarAnexo, enviarAnexo, excluirAnexo, listarAnexos, NOMES_ANEXOS, type Anexo, type DonoAnexo } from '../api/anexos'
import { ApiError } from '../api/api'
import { EXTENSOES, formatoDe, validarArquivo } from '../anexoForm'
import { BOTAO_SECUNDARIO, CARTAO, ERRO, FOCO } from '../estilos'
import { dataHora, tamanhoDeArquivo } from '../formato'
import { useBusca } from '../useBusca'
import { salvarArquivo } from '../salvarArquivo'
import Aviso from './Aviso'
import BotaoExcluir from './BotaoExcluir'
import Campo from './Campo'
import Falha from './Falha'

// Nos documentos do colaborador a pessoa escolhe o tipo; na falta e no exame a API define
const TIPOS_DOCUMENTO = ['CONTRATO', 'DOCUMENTO', 'OUTRO'] as const

type Props = { dono: DonoAnexo; titulo: string; escolherTipo?: boolean }
type Erros = { tipo?: string; arquivo?: string }

// Lista, envia, baixa e exclui os arquivos de um colaborador, falta ou exame
export default function Anexos({ dono, titulo, escolherTipo }: Props) {
  const consulta = new URLSearchParams(dono)
  const lista = useBusca(() => listarAnexos(consulta), consulta.toString())
  const [erros, setErros] = useState<Erros>({})
  const [erroGeral, setErroGeral] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)

  // Uma ação por vez. Limite de anexos e outras recusas vêm com a mensagem da API
  async function fazer(acao: () => Promise<void>) {
    if (ocupado) return
    setOcupado(true)
    setErroGeral('')
    setAviso('')
    try {
      await acao()
    } catch (falha) {
      setErroGeral(falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')
    }
    setOcupado(false)
  }

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const formulario = evento.currentTarget
    const tipo = (formulario.elements.namedItem('tipo') as HTMLSelectElement | null)?.value
    const arquivo = (formulario.elements.namedItem('arquivo') as HTMLInputElement).files?.[0]

    const novos: Erros = {
      tipo: escolherTipo && !tipo ? 'Escolha o tipo do documento.' : undefined,
      arquivo: validarArquivo(arquivo) ?? undefined,
    }
    setErros(novos)
    setErroGeral('')

    // O foco vai para o primeiro campo com problema
    const primeiro = novos.tipo ? 'tipo' : novos.arquivo ? 'arquivo' : null
    if (primeiro) return (formulario.elements.namedItem(primeiro) as HTMLElement).focus()

    fazer(async () => {
      const envio = new URLSearchParams(consulta)
      if (tipo) envio.set('tipo', tipo)
      await enviarAnexo(envio, arquivo!, formatoDe(arquivo!.name)!)
      formulario.reset()
      setAviso('Arquivo enviado.')
      lista.recarregar()
    })
  }

  // A API exige o token, então um link comum não serve: o conteúdo vem por ela
  const baixar = ({ id, nomeArquivo }: Anexo) =>
    fazer(async () => {
      salvarArquivo(await baixarAnexo(id), nomeArquivo)
    })

  const excluir = (id: number) =>
    fazer(async () => {
      await excluirAnexo(id)
      setAviso('Arquivo excluído.')
      lista.recarregar()
    })

  return (
    <section aria-labelledby="titulo-anexos" className="space-y-4 border-t border-linha pt-6">
      <h2 id="titulo-anexos" className="text-xl font-semibold">
        {titulo}
      </h2>
      {aviso && <Aviso texto={aviso} />}

      {lista.erro ? (
        <Falha mensagem={lista.erro} aoTentar={lista.definitivo ? undefined : lista.recarregar} />
      ) : !lista.dados ? (
        <p role="status">Carregando…</p>
      ) : lista.dados.length === 0 ? (
        <p className="text-suave">Nenhum arquivo.</p>
      ) : (
        <ul className={`divide-y divide-linha ${CARTAO}`}>
          {lista.dados.map((anexo) => (
            <li key={anexo.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-40 flex-1">
                <p className="font-medium break-all">{anexo.nomeArquivo}</p>
                <p className="text-sm text-suave">
                  {NOMES_ANEXOS[anexo.tipo]} · {tamanhoDeArquivo(anexo.tamanho)} · {dataHora(anexo.enviadoEm)}
                  {anexo.solicitacaoId !== null && ' · enviado pelo colaborador em Solicitações'}
                </p>
              </div>
              {/* Juntos: em tela estreita, os dois botões descem para baixo do nome */}
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  aria-label={`Baixar ${anexo.nomeArquivo}`}
                  aria-disabled={ocupado}
                  onClick={() => baixar(anexo)}
                  className={`${BOTAO_SECUNDARIO} ${FOCO}`}
                >
                  Baixar
                </button>
                {/* O atestado enviado pela pessoa pertence à solicitação: a API não deixa excluir por aqui */}
                {anexo.solicitacaoId === null && <BotaoExcluir item={`o arquivo ${anexo.nomeArquivo}`} aoConfirmar={() => excluir(anexo.id)} />}
              </div>
            </li>
          ))}
        </ul>
      )}

      <p role="alert" className={`${ERRO} empty:hidden`}>
        {erroGeral}
      </p>

      <form noValidate onSubmit={enviar} className="space-y-4">
        {escolherTipo && (
          <Campo id="anexo-tipo" rotulo="Tipo do documento" erro={erros.tipo}>
            {(a) => (
              <select {...a} name="tipo" className={`${a.className} cursor-pointer`} defaultValue="">
                <option value="">Escolha</option>
                {TIPOS_DOCUMENTO.map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {NOMES_ANEXOS[tipo]}
                  </option>
                ))}
              </select>
            )}
          </Campo>
        )}
        <Campo id="anexo-arquivo" rotulo="Arquivo" dica="PDF, JPEG ou PNG, até 3 MB. É enviado pelo botão abaixo, na hora." erro={erros.arquivo}>
          {(a) => <input {...a} type="file" name="arquivo" accept={EXTENSOES} className={`${a.className} cursor-pointer py-2`} />}
        </Campo>
        <button type="submit" aria-disabled={ocupado} className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
          {ocupado ? 'Aguarde…' : 'Enviar arquivo'}
        </button>
      </form>
    </section>
  )
}
