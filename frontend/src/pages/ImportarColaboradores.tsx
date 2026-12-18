import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '../api/api'
import { listarCargos } from '../api/cargos'
import { importarColaboradores } from '../api/colaboradores'
import Campo from '../components/Campo'
import Falha from '../components/Falha'
import Titulo from '../components/Titulo'
import { BOTAO, BOTAO_SECUNDARIO, CARTAO, ERRO, FOCO } from '../estilos'
import { decodificar, juntarProblemas, lerPlanilha, type Leitura } from '../importacao'

const LINK = `text-principal underline underline-offset-4 ${FOCO}`

const mensagemDe = (falha: unknown) => (falha instanceof ApiError ? falha.message : 'Algo deu errado. Tente novamente.')
const dadosDe = (leitura: Leitura) => leitura.pessoas.map((pessoa) => pessoa.dados)
const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

// O que se diz da planilha conferida
function resumo({ pessoas, problemas }: Leitura) {
  if (problemas.length) return `${contar(problemas.length, 'problema encontrado', 'problemas encontrados')}. Nada foi gravado.`
  return `${contar(pessoas.length, 'colaborador pronto', 'colaboradores prontos')} para importar. Nada foi gravado ainda.`
}

// Escolher o arquivo só confere; gravar depende do botão, que aparece sem problemas
export default function ImportarColaboradores() {
  const navegar = useNavigate()
  const [arquivo, setArquivo] = useState<File>()
  const [leitura, setLeitura] = useState<Leitura>()
  const [ocupado, setOcupado] = useState('') // o que está sendo feito, para mostrar na tela
  const [falha, setFalha] = useState('')

  async function conferir(escolhido: File) {
    setArquivo(escolhido)
    setLeitura(undefined)
    setFalha('')
    if (!/\.csv$/i.test(escolhido.name)) {
      const mensagem = 'O arquivo não é CSV. Na planilha, salve ou baixe como CSV e escolha o arquivo novo.'
      return setLeitura({ pessoas: [], problemas: [{ linha: 1, mensagem }], ignoradas: [] })
    }

    setOcupado('Conferindo a planilha…')
    try {
      // Busca os cargos a cada vez: a pessoa pode ter acabado de cadastrar o que faltava
      const [conteudo, cargos] = await Promise.all([escolhido.arrayBuffer(), listarCargos()])
      const lida = lerPlanilha(decodificar(conteudo), cargos)
      // Com erros na leitura, a API ainda confere as outras linhas, para listar tudo de uma vez
      const { erros } = lida.pessoas.length ? await importarColaboradores(dadosDe(lida), false) : { erros: [] }
      setLeitura({ ...lida, problemas: juntarProblemas(lida, erros) })
    } catch (erro) {
      setFalha(mensagemDe(erro))
    }
    setOcupado('')
  }

  async function importar() {
    if (ocupado || !leitura) return
    setOcupado('Importando…')
    setFalha('')
    try {
      const { importados, erros } = await importarColaboradores(dadosDe(leitura), true)
      if (!erros.length) {
        const aviso = `${contar(importados, 'colaborador importado', 'colaboradores importados')}.`
        return navegar('/colaboradores', { state: { aviso } })
      }
      // Algo mudou depois da conferência, como um CPF cadastrado por outra pessoa
      setLeitura({ ...leitura, problemas: juntarProblemas(leitura, erros) })
    } catch (erro) {
      setFalha(mensagemDe(erro))
    }
    setOcupado('')
  }

  return (
    <>
      <Titulo titulo="Importar colaboradores" subtitulo="Cadastre várias pessoas de uma vez, a partir de uma planilha." />

      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Baixe o{' '}
          <a href="/modelo-colaboradores.csv" download className={LINK}>
            modelo da planilha
          </a>{' '}
          e troque a linha de exemplo pelos seus dados.
        </li>
        <li>
          Use os nomes de cargo como estão em{' '}
          <Link to="/cargos" className={LINK}>
            Cargos
          </Link>
          . Cadastre antes os que faltarem.
        </li>
        <li>Salve como CSV e escolha o arquivo abaixo. Nada é gravado antes de você confirmar.</li>
      </ol>

      <div className={`${CARTAO} p-4`}>
        <Campo id="arquivo" rotulo="Planilha em CSV" dica="Até 200 pessoas. E-mail, telefone e término podem ficar vazios; no estágio, o término é obrigatório.">
          {(a) => (
            <input
              {...a}
              className={`${a.className} cursor-pointer py-2 file:mr-3 file:cursor-pointer file:font-medium file:text-principal`}
              type="file"
              accept=".csv"
              // Limpa a escolha anterior: sem isso, o mesmo arquivo corrigido não seria lido de novo
              onClick={(e) => (ocupado ? e.preventDefault() : (e.currentTarget.value = ''))}
              onChange={(e) => {
                const escolhido = e.target.files?.[0]
                if (escolhido && !ocupado) conferir(escolhido)
              }}
            />
          )}
        </Campo>
      </div>

      {/* Fica sempre na página, para o leitor de tela anunciar cada mudança */}
      <p role="status" className="font-medium wrap-anywhere empty:hidden">
        {ocupado || (leitura && `${arquivo?.name}: ${resumo(leitura)}`)}
      </p>

      {/* Sem leitura, a falha foi ao conferir. Com ela, foi ao gravar, e o botão continua abaixo */}
      {falha && !leitura && <Falha mensagem={falha} aoTentar={() => !ocupado && conferir(arquivo!)} />}
      {falha && leitura && (
        <p role="alert" className={ERRO}>
          {falha}
        </p>
      )}

      {leitura && leitura.ignoradas.length > 0 && (
        <p className="text-suave wrap-anywhere">Colunas que não serão importadas: {leitura.ignoradas.join(', ')}.</p>
      )}

      {leitura && leitura.problemas.length > 0 && (
        <section aria-labelledby="titulo-problemas" className={`${CARTAO} space-y-3 p-4`}>
          <h2 id="titulo-problemas" className="text-lg font-semibold">
            Corrija na planilha e escolha o arquivo de novo
          </h2>
          <ul className="space-y-1">
            {leitura.problemas.map(({ linha, mensagem }) => (
              <li key={`${linha} ${mensagem}`} className="wrap-anywhere">
                <span className="font-medium">Linha {linha}:</span> {mensagem}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        {leitura && !leitura.problemas.length && (
          <button type="button" onClick={importar} aria-disabled={!!ocupado} className={`${BOTAO} ${FOCO}`}>
            Importar {contar(leitura.pessoas.length, 'colaborador', 'colaboradores')}
          </button>
        )}
        <Link to="/colaboradores" className={`${BOTAO_SECUNDARIO} ${FOCO}`}>
          Cancelar
        </Link>
      </div>
    </>
  )
}
