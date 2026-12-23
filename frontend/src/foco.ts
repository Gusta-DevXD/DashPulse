// Um "Tentar novamente" some enquanto carrega, e o foco voltaria para o topo da página.
// Antes disso, o foco vai para o bloco em volta, que continua na tela
export function manterFoco(botao: HTMLElement) {
  const bloco = botao.closest<HTMLElement>('li, section, main')
  if (!bloco) return
  bloco.tabIndex = -1 // pode receber o foco pelo código, sem entrar na ordem do Tab
  bloco.focus({ preventScroll: true })
}
