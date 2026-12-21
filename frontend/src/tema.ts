// Tema da tela. 'auto' segue o sistema operacional
export type Tema = 'auto' | 'claro' | 'escuro'

const CHAVE = 'tema'

// Guardado no navegador. Com o armazenamento bloqueado, fica no automático
export function temaSalvo(): Tema {
  try {
    const salvo = localStorage.getItem(CHAVE)
    return salvo === 'claro' || salvo === 'escuro' ? salvo : 'auto'
  } catch {
    return 'auto'
  }
}

// O tema que está valendo na tela. No automático, é o do sistema operacional
export function temaEfetivo(tema: Tema): 'claro' | 'escuro' {
  if (tema !== 'auto') return tema
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro'
}

// O index.css lê o data-tema do <html>
export function aplicarTema(tema: Tema) {
  document.documentElement.dataset.tema = tema
}

export function escolherTema(tema: Tema) {
  aplicarTema(tema)
  try {
    localStorage.setItem(CHAVE, tema)
  } catch {
    // Sem armazenamento, a escolha vale até a página ser recarregada
  }
}
