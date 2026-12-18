import type { Perfil, Usuario } from '../api/api'
import { CARTAO } from '../estilos'

// Nomes dos perfis como aparecem na tela
const PERFIS: Record<Perfil, string> = {
  ADMIN: 'Administrador',
  FINANCEIRO: 'Financeiro',
  RH: 'RH',
  GESTOR: 'Gestor',
  FUNCIONARIO: 'Funcionário',
}

// Conteúdo da página inicial; o cabeçalho e o menu vêm do Layout
export default function Inicio({ usuario }: { usuario: Usuario }) {
  return (
    <>
      <div className="rounded-xl bg-principal p-8 text-sobre-principal">
        <h1 className="text-4xl font-semibold">Olá!</h1>
        <p className="mt-2 text-lg">Este é o DashPulse, a gestão de RH e financeiro.</p>
      </div>

      <section
        aria-labelledby="sua-conta"
        className={`${CARTAO} p-6`}
      >
        <h2 id="sua-conta" className="text-xl font-semibold">
          Sua conta
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-suave">E-mail</dt>
            <dd className="font-medium break-all">{usuario.email}</dd>
          </div>
          <div>
            <dt className="text-sm text-suave">Perfil</dt>
            <dd className="font-medium">{PERFIS[usuario.perfil]}</dd>
          </div>
        </dl>
      </section>
    </>
  )
}
