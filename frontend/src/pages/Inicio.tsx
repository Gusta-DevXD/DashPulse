import type { Usuario } from '../api/api'

// Página provisória: a área logada completa, com o botão Sair, entra na etapa 4
export default function Inicio({ usuario }: { usuario: Usuario }) {
  return (
    <main className="grid min-h-svh place-items-center bg-white p-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="text-center">
        <h1 className="text-3xl font-semibold">DashPulse</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          Você entrou como {usuario.email} ({usuario.perfil}).
        </p>
      </div>
    </main>
  )
}
