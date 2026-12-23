import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { ApiError, sair, type Usuario } from '../api/api'
import { NOMES_PERFIS, paginasDe } from '../paginas'
import { BOTAO_SECUNDARIO, ERRO, FOCO, FUNDO } from '../estilos'
import { escolherTema, temaEfetivo, temaSalvo, type Tema } from '../tema'

// Traço dos ícones de tema e a animação da troca (sem movimento para quem prefere assim)
const TRACO = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const DESENHO = 'absolute inset-0 size-5 transition-all duration-500 ease-in-out motion-reduce:transition-none'
// Um encolhe até sumir; só depois o outro cresce (delay-500 é a duração do que sai)
const ESCONDIDO = 'scale-0 opacity-0'
const VISIVEL = 'scale-100 opacity-100 delay-500'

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

  // Sol no tema claro, lua no escuro. O clique troca para o outro.
  // Como o botão de sair, aparece num lugar no celular e em outro na tela larga
  const seletorTema = (classes: string) => {
    const atual = temaEfetivo(tema)
    const outro = atual === 'escuro' ? 'claro' : 'escuro'
    return (
      <button
        type="button"
        onClick={() => mudarTema(outro)}
        aria-label={`Mudar para o tema ${outro}`}
        title={`Mudar para o tema ${outro}`}
        // Classes próprias: as do "Sair" têm px-5, que deixaria o desenho sem espaço
        className={`inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-texto/5 ${FOCO} ${classes}`}
      >
        {/* Os dois desenhos ficam empilhados: o que sai encolhe e some, e só então o outro cresce no lugar.
            Desenhos sem texto: o aria-label acima é o nome do botão */}
        <span className="relative size-5">
          <svg viewBox="0 0 24 24" aria-hidden="true" className={`${DESENHO} ${atual === 'escuro' ? VISIVEL : ESCONDIDO}`} {...TRACO}>
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
          </svg>
          <svg viewBox="0 0 24 24" aria-hidden="true" className={`${DESENHO} ${atual === 'escuro' ? ESCONDIDO : VISIVEL}`} {...TRACO}>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
        </span>
      </button>
    )
  }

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
          <span className="flex items-center gap-2 text-xl font-semibold text-principal">
            {/* O mesmo desenho do ícone da aba. alt vazio: o nome ao lado já diz tudo */}
            <img src="/favicon.svg" alt="" className="size-7" />
            DashPulse
          </span>
          <div className="flex items-center gap-3 md:hidden">
            {seletorTema('')}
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
          {/* O botão de tema fica na frente do usuário logado */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium break-all">{usuario.email}</p>
              <p className="text-sm text-suave">{NOMES_PERFIS[usuario.perfil]}</p>
            </div>
            {seletorTema('')}
          </div>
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
