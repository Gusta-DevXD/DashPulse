import type { Usuario } from '../api/api'
import Calendario from '../components/Calendario'
import Titulo from '../components/Titulo'
import { CARTAO } from '../estilos'
import { NOMES_PERFIS } from '../paginas'

// Conteúdo da página inicial; o cabeçalho e o menu vêm do Layout
export default function Inicio({ usuario }: { usuario: Usuario }) {
  return (
    <>
      <Titulo titulo="Olá!" subtitulo="Este é o DashPulse, a gestão de RH e financeiro." />

      <Calendario />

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
            <dd className="font-medium">{NOMES_PERFIS[usuario.perfil]}</dd>
          </div>
        </dl>
      </section>
    </>
  )
}
