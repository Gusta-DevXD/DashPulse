import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { ApiError, sair, type Usuario } from '../api/api'
import { NOMES_PERFIS, paginasDe } from '../paginas'
import { BOTAO_SECUNDARIO, ERRO, FOCO, FUNDO } from '../estilos'
import { escolherTema, temaSalvo, type Tema } from '../tema'

// Moldura das telas de quem está logado: cabeçalho, menu e a tela da rota atual (Outlet)
export default function Layout({ usuario }: { usuario: Usuario }) {
  const [saindo, setSaindo] = useState(false)
  const [erro, setErro] = useState('')
  const [tema, setTema] = useState(temaSalvo)

  async function aoSair() {
    if (saindo) return
    setSaindo(true)
    setErro('')
    try {
      // Quando dá certo, o App é avisado e troca para o login
      await sair()
    } catch (falha) {
      setErro(falha instanceof ApiError ? falha.message : 'Não foi possível sair. Tente novamente.')
      setSaindo(false)
    }
  }

  const paginas = paginasDe(usuario.perfil)
  const grupos = [...new Set(paginas.map((pagina) => pagina.grupo))]

  // Aparece num lugar no celular e em outro na tela larga. O escondido sai também do
  // teclado e do leitor de tela, e a ordem do Tab acompanha o que se vê
  const botaoSair = (classes: string) => (
    <button type="button" onClick={aoSair} aria-disabled={saindo} className={`${BOTAO_SECUNDARIO} ${FOCO} ${classes}`}>
      {saindo ? 'Saindo…' : 'Sair'}
    </button>
  )

  function mudarTema(novo: Tema) {
    escolherTema(novo)
    setTema(novo)
  }

  // Como o botão de sair, aparece num lugar no celular e em outro na tela larga
  const seletorTema = (classes: string) => (
    <label className={`items-center justify-between gap-2 text-sm ${classes}`}>
      Tema
      <select
        value={tema}
        onChange={(e) => mudarTema(e.target.value as Tema)}
        className={`h-11 cursor-pointer rounded-md border border-borda bg-cartao px-2 ${FOCO}`}
      >
        <option value="auto">Automático</option>
        <option value="claro">Claro</option>
        <option value="escuro">Escuro</option>
      </select>
    </label>
  )

  return (
    <div className={`${FUNDO} flex flex-col md:flex-row`}>
      {/* Só aparece com o foco do teclado: pula o menu */}
      <a
        href="#conteudo"
        className={`sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:rounded-md focus:bg-principal focus:px-4 focus:py-2 focus:text-sobre-principal ${FOCO}`}
      >
        Pular para o conteúdo
      </a>

      {/* No celular é uma barra no topo; a partir de md, uma lateral que acompanha a rolagem */}
      <header className="border-b border-linha bg-cartao md:sticky md:top-0 md:flex md:h-svh md:w-60 md:shrink-0 md:flex-col md:overflow-y-auto md:border-r md:border-b-0">
        {/* flex-wrap: em tela muito estreita o tema e o "Sair" descem para a linha de baixo */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-3 md:py-5">
          <span className="text-xl font-semibold text-principal">DashPulse</span>
          <div className="flex items-center gap-3 md:hidden">
            {seletorTema('flex')}
            {botaoSair('')}
          </div>
        </div>

        <nav aria-label="Menu principal" className="flex flex-wrap gap-1 px-3 pb-3 md:flex-col md:gap-4">
          {grupos.map((grupo, i) => (
            <div key={grupo}>
              {/* O título só aparece na lateral, mas o leitor de tela o usa sempre como nome da lista */}
              <p id={`grupo-${i}`} className="hidden px-3 pb-1 text-sm text-suave md:block">
                {grupo}
              </p>
              <ul aria-labelledby={`grupo-${i}`} className="flex flex-wrap gap-1 md:flex-col">
                {paginas
                  .filter((pagina) => pagina.grupo === grupo)
                  .map((pagina) => (
                    <li key={pagina.caminho}>
                      {/* end: o "Início" não fica marcado nas outras telas. O NavLink põe o aria-current */}
                      <NavLink
                        to={pagina.caminho}
                        end={pagina.caminho === '/'}
                        className={({ isActive }) =>
                          `flex h-11 items-center rounded-md px-3 font-medium ${FOCO} ${
                            isActive ? 'bg-principal-fraca text-principal' : 'hover:bg-texto/5'
                          }`
                        }
                      >
                        {pagina.nome}
                      </NavLink>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </nav>

        {/* Conta de quem está logado, no pé da lateral */}
        <div className="mt-auto hidden space-y-3 border-t border-linha p-4 md:block">
          <div>
            <p className="text-sm font-medium break-all">{usuario.email}</p>
            <p className="text-sm text-suave">{NOMES_PERFIS[usuario.perfil]}</p>
          </div>
          {seletorTema('flex')}
          {botaoSair('w-full justify-center')}
        </div>
      </header>

      {/* min-w-0: uma tabela larga rola dentro dela, sem alargar a página */}
      <main id="conteudo" tabIndex={-1} className="min-w-0 flex-1 px-6 py-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <p role="alert" className={`${ERRO} empty:hidden`}>
            {erro}
          </p>
          <Outlet />
        </div>
      </main>
    </div>
  )
}
