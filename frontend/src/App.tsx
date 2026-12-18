import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import type { Usuario } from './api/api'
import Inicio from './pages/Inicio'
import Login from './pages/Login'

// Todas as telas do sistema são declaradas aqui
export default function App() {
  // Por enquanto some ao recarregar; a etapa 4 recupera a sessão pelo cookie
  const [usuario, setUsuario] = useState<Usuario | null>(null)

  return (
    <Routes>
      <Route path="/login" element={usuario ? <Navigate to="/" replace /> : <Login aoEntrar={setUsuario} />} />
      <Route path="*" element={usuario ? <Inicio usuario={usuario} /> : <Navigate to="/login" replace />} />
    </Routes>
  )
}
