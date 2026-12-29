import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { aoEncerrarSessao, ApiError, renovarSessao, type Usuario } from './api/api'
import Layout from './components/Layout'
import { BOTAO, FOCO, FUNDO } from './estilos'
import { manterFoco } from './foco'
import AusenciaForm from './pages/AusenciaForm'
import Ausencias from './pages/Ausencias'
import CargoForm from './pages/CargoForm'
import ColaboradorForm from './pages/ColaboradorForm'
import Cargos from './pages/Cargos'
import Colaboradores from './pages/Colaboradores'
import DefinirSenha from './pages/DefinirSenha'
import EsqueciSenha from './pages/EsqueciSenha'
import ExameForm from './pages/ExameForm'
import Exames from './pages/Exames'
import EspelhoPonto from './pages/EspelhoPonto'
import EventoForm from './pages/EventoForm'
import Eventos from './pages/Eventos'
import Feriados from './pages/Feriados'
import FaltaForm from './pages/FaltaForm'
import Faltas from './pages/Faltas'
import HorarioForm from './pages/HorarioForm'
import Horarios from './pages/Horarios'
import ImportarColaboradores from './pages/ImportarColaboradores'
import Inicio from './pages/Inicio'
import Login from './pages/Login'
import Marcacoes from './pages/Marcacoes'
import MeusDados from './pages/MeusDados'
import AtestadoForm from './pages/AtestadoForm'
import MinhasSolicitacoes from './pages/MinhasSolicitacoes'
import Pendencias from './pages/Pendencias'
import Seguranca from './pages/Seguranca'
import SolicitacaoForm from './pages/SolicitacaoForm'
import Solicitacoes from './pages/Solicitacoes'
import TiposVale from './pages/TiposVale'
import TipoValeForm from './pages/TipoValeForm'
import UsuarioForm from './pages/UsuarioForm'
import Usuarios from './pages/Usuarios'
import Vales from './pages/Vales'
import ValesDoColaborador from './pages/ValesDoColaborador'
import { paginasDe, podeAlterar, podeFecharVales, podeMarcarReunioes, podeVerVales } from './paginas'

// Todas as telas do sistema são declaradas aqui
export default function App() {
  // undefined: ainda verificando a sessão; null: sem sessão
  const [usuario, setUsuario] = useState<Usuario | null | undefined>(undefined)
  const [falha, setFalha] = useState('')
  const { pathname } = useLocation()

  // Ao abrir ou recarregar a página, o cookie devolve a sessão
  const recuperar = useCallback(() => {
    renovarSessao().then(setUsuario, (erro) =>
      setFalha(erro instanceof ApiError ? erro.message : 'Não foi possível abrir o sistema.'),
    )
  }, [])

  useEffect(recuperar, [recuperar])
  // Logout nesta ou em outra aba, ou sessão expirada: volta para o login
  useEffect(() => aoEncerrarSessao(() => setUsuario(null)), [])

  // O link do e-mail vale com ou sem sessão: a tela não depende da verificação
  if (pathname === '/definir-senha') return <DefinirSenha logado={!!usuario} />

  if (usuario === undefined) {
    return (
      <main className={`${FUNDO} grid place-items-center p-6 text-center`}>
        {falha ? (
          <div className="space-y-4">
            <p role="alert">{falha}</p>
            <button
              type="button"
              onClick={(e) => {
                manterFoco(e.currentTarget)
                setFalha('')
                recuperar()
              }}
              className={`${BOTAO} ${FOCO}`}
            >
              Tentar novamente
            </button>
            {/* O limite de renovações não vale para o login: dá para seguir por ele */}
            <button type="button" onClick={() => setUsuario(null)} className={`mx-auto block h-11 cursor-pointer underline ${FOCO}`}>
              Entrar com e-mail e senha
            </button>
          </div>
        ) : (
          <p role="status">Carregando…</p>
        )}
      </main>
    )
  }

  // Sem sessão, qualquer endereço leva ao login
  if (!usuario) {
    return (
      <Routes>
        <Route path="/login" element={<Login aoEntrar={setUsuario} />} />
        <Route path="/esqueci-senha" element={<EsqueciSenha />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }

  // A tela de cada item do menu
  const telas: Record<string, ReactNode> = {
    '/': <Inicio usuario={usuario} />,
    '/pendencias': <Pendencias podeAbrirColaborador={podeAlterar(usuario.perfil)} />,
    '/eventos': <Eventos usuario={usuario} />,
    '/cargos': <Cargos podeAlterar={podeAlterar(usuario.perfil)} />,
    '/colaboradores': <Colaboradores podeAlterar={podeAlterar(usuario.perfil)} podeVerVales={podeVerVales(usuario.perfil)} />,
    '/exames': <Exames />,
    '/ausencias': <Ausencias podeAlterar={podeAlterar(usuario.perfil)} />,
    '/solicitacoes': <Solicitacoes />,
    '/faltas': <Faltas podeAlterar={podeAlterar(usuario.perfil)} />,
    '/espelho': <EspelhoPonto equipe podeAlterar={podeAlterar(usuario.perfil)} />,
    '/meu-ponto': <EspelhoPonto equipe={false} podeAlterar={false} />,
    '/marcacoes': <Marcacoes />,
    '/horarios': <Horarios />,
    '/feriados': <Feriados podeAlterar={podeAlterar(usuario.perfil)} />,
    '/vales': <Vales podeFechar={podeFecharVales(usuario.perfil)} />,
    '/tipos-vale': <TiposVale />,
    '/usuarios': <Usuarios />,
    '/meus-dados': <MeusDados />,
    '/minhas-solicitacoes': <MinhasSolicitacoes />,
    '/seguranca': <Seguranca />,
  }

  // Só existem as rotas das telas do perfil: o resto, inclusive /login, volta ao início
  return (
    <Routes>
      <Route element={<Layout usuario={usuario} />}>
        {paginasDe(usuario.perfil).map(({ caminho }) => (
          <Route key={caminho} path={caminho} element={telas[caminho]} />
        ))}
        {/* Qualquer perfil pede as próprias férias e envia o próprio atestado */}
        <Route path="/minhas-solicitacoes/nova" element={<SolicitacaoForm />} />
        <Route path="/minhas-solicitacoes/atestado" element={<AtestadoForm />} />
        {podeAlterar(usuario.perfil) && (
          <>
            <Route path="/cargos/novo" element={<CargoForm />} />
            <Route path="/cargos/:id" element={<CargoForm />} />
            <Route path="/colaboradores/novo" element={<ColaboradorForm />} />
            <Route path="/colaboradores/importar" element={<ImportarColaboradores />} />
            <Route path="/colaboradores/:id" element={<ColaboradorForm />} />
            {/* Quem altera cargos (ADMIN e RH) é quem acessa os exames */}
            <Route path="/exames/novo" element={<ExameForm />} />
            <Route path="/exames/:id" element={<ExameForm />} />
            <Route path="/ausencias/nova" element={<AusenciaForm />} />
            <Route path="/ausencias/:id" element={<AusenciaForm />} />
            <Route path="/faltas/nova" element={<FaltaForm />} />
            <Route path="/faltas/:id" element={<FaltaForm />} />
            <Route path="/horarios/novo" element={<HorarioForm />} />
            <Route path="/horarios/:id" element={<HorarioForm />} />
          </>
        )}
        {/* O GESTOR também marca reuniões; numa de outro, a tela avisa e a API recusa */}
        {podeMarcarReunioes(usuario.perfil) && (
          <>
            <Route path="/eventos/nova" element={<EventoForm usuario={usuario} />} />
            <Route path="/eventos/:id" element={<EventoForm usuario={usuario} />} />
          </>
        )}
        {podeVerVales(usuario.perfil) && (
          <>
            <Route path="/tipos-vale/novo" element={<TipoValeForm />} />
            <Route path="/tipos-vale/:id" element={<TipoValeForm />} />
            <Route path="/colaboradores/:id/vales" element={<ValesDoColaborador />} />
          </>
        )}
        {usuario.perfil === 'ADMIN' && (
          <>
            <Route path="/usuarios/novo" element={<UsuarioForm euId={usuario.id} />} />
            <Route path="/usuarios/:id" element={<UsuarioForm euId={usuario.id} />} />
          </>
        )}
        {/* Endereços antigos, que viraram uma tela só */}
        <Route path="/trocar-senha" element={<Navigate to="/seguranca" replace />} />
        <Route path="/segundo-fator" element={<Navigate to="/seguranca" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
