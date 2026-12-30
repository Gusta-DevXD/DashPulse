import type { Usuario } from '../api/api'
import AvisosSolicitacoes from '../components/AvisosSolicitacoes'
import Calendario from '../components/Calendario'
import Painel from '../components/Painel'
import Titulo from '../components/Titulo'
import UltimasAlteracoes from '../components/UltimasAlteracoes'
import { NOMES_PERFIS, podeAlterar } from '../paginas'

// Conteúdo da página inicial; o cabeçalho e o menu vêm do Layout
export default function Inicio({ usuario }: { usuario: Usuario }) {
  return (
    <>
      <Titulo titulo="Olá!" subtitulo={`${usuario.email} · ${NOMES_PERFIS[usuario.perfil]}`} />
      <AvisosSolicitacoes perfil={usuario.perfil} />
      <Painel perfil={usuario.perfil} />
      {podeAlterar(usuario.perfil) && <UltimasAlteracoes />}
      <Calendario />
    </>
  )
}
