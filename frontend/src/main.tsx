import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App.tsx'
import { aplicarTema, temaSalvo } from './tema'

// Antes de desenhar, para a tela não abrir no tema errado
aplicarTema(temaSalvo())

// O BrowserRouter liga as telas ao endereço da página
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
