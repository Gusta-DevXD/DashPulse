import { useState } from 'react'
import { ApiError, sair, type Perfil, type Usuario } from '../api/api'
import { BOTAO, ERRO, FUNDO } from '../estilos'

// Nomes dos perfis como aparecem na tela
const PERFIS: Record<Perfil, string> = {
  ADMIN: 'Administrador',
  FINANCEIRO: 'Financeiro',
  RH: 'RH',
  GESTOR: 'Gestor',
  FUNCIONARIO: 'Funcionário',
}

export default function Inicio({ usuario }: { usuario: Usuario }) {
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
    <div className={FUNDO}>
      <header className="border-b border-green-500/30 bg-black text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-6 py-3">
          <span className="text-xl font-semibold text-green-500">DashPulse</span>
          {/* O cabeçalho é preto nos dois temas, então o contorno do foco é sempre verde */}
          <button
            type="button"
            onClick={aoSair}
            aria-disabled={saindo}
            className={`${BOTAO} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-500`}
          >
            {saindo ? 'Saindo…' : 'Sair'}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-6 py-8">
        <p role="alert" className={`${ERRO} empty:hidden`}>
          {erro}
        </p>

        <div className="rounded-xl bg-green-500 p-8 text-black">
          <h1 className="text-4xl font-semibold">Olá!</h1>
          <p className="mt-2 text-lg">Este é o DashPulse, a gestão de RH e financeiro.</p>
        </div>

        <section
          aria-labelledby="sua-conta"
          className="rounded-xl border border-black/15 bg-white p-6 dark:border-green-500/30 dark:bg-neutral-950"
        >
          <h2 id="sua-conta" className="text-xl font-semibold">
            Sua conta
          </h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm opacity-70">E-mail</dt>
              <dd className="font-medium break-all">{usuario.email}</dd>
            </div>
            <div>
              <dt className="text-sm opacity-70">Perfil</dt>
              <dd className="font-medium">{PERFIS[usuario.perfil]}</dd>
            </div>
          </dl>
        </section>
      </main>
    </div>
  )
}
