import { useEffect } from 'react'

// Pergunta antes de perder o que só está na tela: ao recarregar ou fechar a aba, e ao clicar
// num link do sistema. O botão voltar do navegador não passa por aqui
export function useAvisoDeSaida(ativo: boolean, pergunta: string) {
  useEffect(() => {
    if (!ativo) return
    const aoFechar = (evento: BeforeUnloadEvent) => evento.preventDefault()
    // Na captura, antes do React: com o preventDefault, o React Router não troca de tela
    const aoClicar = (evento: MouseEvent) => {
      // Fica de fora o "Pular para o conteúdo" (#) e o clique que abre outra aba
      const link = evento.target instanceof Element && evento.target.closest('a[href]:not([href^="#"])')
      if (!link || evento.ctrlKey || evento.metaKey || evento.shiftKey) return
      if (!window.confirm(pergunta)) evento.preventDefault()
    }
    window.addEventListener('beforeunload', aoFechar)
    document.addEventListener('click', aoClicar, true)
    return () => {
      window.removeEventListener('beforeunload', aoFechar)
      document.removeEventListener('click', aoClicar, true)
    }
  }, [ativo, pergunta])
}
