import { Route, Routes } from 'react-router'

// Página provisória: o login e a área logada entram nas próximas etapas
function Inicio() {
  return (
    <main className="grid min-h-svh place-items-center bg-white p-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="text-center">
        <h1 className="text-3xl font-semibold">DashPulse</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">Gestão de RH e financeiro</p>
      </div>
    </main>
  )
}

// Todas as telas do sistema são declaradas aqui
export default function App() {
  return (
    <Routes>
      <Route path="*" element={<Inicio />} />
    </Routes>
  )
}
