import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { ApiError, sair, type Usuario } from '../api/api'
import { paginasDe } from '../paginas'
import { BOTAO, ERRO, FOCO, FUNDO } from '../estilos'

// O cabeçalho é preto nos dois temas, então o contorno do foco nele é sempre verde
const FOCO_NO_PRETO = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-500'

// Moldura das telas de quem está logado: cabeçalho, menu e a tela da rota atual (Outlet)
export default function Layout({ usuario }: { usuario: Usuario }) {
  const [saindo, setSaindo] = useState(false)
  const [erro, setErro] = useState('')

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

  return (
    <div className={`${FUNDO} flex flex-col`}>
      {/* Só aparece com o foco do teclado: pula o cabeçalho e o menu */}
      <a
        href="#conteudo"
        className={`sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:rounded-md focus:bg-green-500 focus:px-4 focus:py-2 focus:text-black ${FOCO}`}
      >
        Pular para o conteúdo
      </a>

      <header className="border-b border-green-500/30 bg-black text-white">
        <div className="flex items-center justify-between gap-4 px-6 py-3">
          <span className="text-xl font-semibold text-green-500">DashPulse</span>
          <button type="button" onClick={aoSair} aria-disabled={saindo} className={`${BOTAO} ${FOCO_NO_PRETO}`}>
            {saindo ? 'Saindo…' : 'Sair'}
          </button>
        </div>
      </header>

      {/* No celular o menu fica no topo; a partir de md, na lateral */}
      <div className="flex flex-1 flex-col md:flex-row">
        <nav aria-label="Menu principal" className="border-b border-black/15 p-3 md:w-56 md:border-r md:border-b-0 dark:border-green-500/30">
          <ul className="flex flex-wrap gap-1 md:flex-col">
            {paginasDe(usuario.perfil).map((pagina) => (
              <li key={pagina.caminho}>
                {/* end: o "Início" não fica marcado nas outras telas. O NavLink põe o aria-current */}
                <NavLink
                  to={pagina.caminho}
                  end={pagina.caminho === '/'}
                  className={({ isActive }) =>
                    `flex h-11 items-center rounded-md px-3 font-medium ${FOCO} ${
                      isActive ? 'bg-green-500 text-black' : 'hover:bg-black/5 dark:hover:bg-white/10'
                    }`
                  }
                >
                  {pagina.nome}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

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
    </div>
  )
}
