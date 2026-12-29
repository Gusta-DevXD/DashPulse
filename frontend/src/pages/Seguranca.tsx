import CodigoNoLogin from '../components/CodigoNoLogin'
import Titulo from '../components/Titulo'
import TrocarSenha from '../components/TrocarSenha'

// Tudo o que protege a conta, num lugar só
export default function Seguranca() {
  return (
    <div className="max-w-lg space-y-6">
      <Titulo titulo="Senha e segurança" subtitulo="O que protege a sua conta." />
      <CodigoNoLogin />
      <TrocarSenha />
    </div>
  )
}
