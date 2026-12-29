// Cliente da API e da sessão. O token de acesso fica só em memória (nunca no localStorage);
// quem mantém o login ao recarregar a página é o cookie, que o JavaScript não lê

export type Perfil = 'ADMIN' | 'FINANCEIRO' | 'RH' | 'GESTOR' | 'FUNCIONARIO'
export type Usuario = { id: number; email: string; perfil: Perfil }
type Sessao = { accessToken: string; usuario: Usuario }
// Senha certa, mas falta o código do e-mail. O desafio identifica este login; enviado: false se o e-mail falhou
export type EtapaCodigo = { etapa: 'CODIGO'; desafio: string; enviado: boolean }

// Erro com a mensagem pronta para a tela. status 0: a API não respondeu
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, mensagem: string) {
    super(mensagem)
    this.status = status
  }
}

const SEM_SERVIDOR = 'Não foi possível falar com o servidor. Tente novamente.'

let accessToken: string | null = null
let renovacao: Promise<Usuario | null> | null = null

// Avisa as outras abas e as telas desta quando a sessão acaba
const abas = new BroadcastChannel('dashpulse-sessao')
const ouvintes = new Set<() => void>()

function encerrarNestaAba() {
  accessToken = null
  ouvintes.forEach((avisar) => avisar())
}

abas.onmessage = encerrarNestaAba

// Devolve a função que cancela a inscrição (serve de limpeza de um useEffect)
export function aoEncerrarSessao(avisar: () => void) {
  ouvintes.add(avisar)
  return () => {
    ouvintes.delete(avisar)
  }
}

// Faz a requisição e devolve a resposta que deu certo. Recusa vira ApiError com a mensagem da API
async function pedir(caminho: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  // Corpo sem tipo informado é JSON; o envio de arquivo informa o dele
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)

  const resposta = await fetch(`/api${caminho}`, { ...init, headers }).catch(() => {
    throw new ApiError(0, SEM_SERVIDOR)
  })
  if (resposta.ok) return resposta

  // Com a API fora do ar, o proxy responde um erro sem JSON
  const corpo = await resposta.json().catch(() => null)
  throw new ApiError(resposta.status, corpo?.error ?? SEM_SERVIDOR)
}

// Desembrulha o envelope { ok, data }
async function requisitar<T>(caminho: string, init?: RequestInit): Promise<T> {
  const resposta = await pedir(caminho, init)
  if (resposta.status === 204) return undefined as T

  const corpo = await resposta.json().catch(() => null)
  if (!corpo?.ok) throw new ApiError(resposta.status, corpo?.error ?? SEM_SERVIDOR)
  return corpo.data as T
}

// Guarda o token e devolve quem entrou
function abrirSessao({ accessToken: token, usuario }: Sessao): Usuario {
  accessToken = token
  return usuario
}

async function pedirRenovacao(): Promise<Usuario | null> {
  try {
    return abrirSessao(await requisitar<Sessao>('/auth/refresh', { method: 'POST' }))
  } catch (erro) {
    // 401: não há sessão. Outras falhas (API fora, limite) sobem para a tela
    if (erro instanceof ApiError && erro.status === 401) return null
    throw erro
  }
}

// Uma renovação por vez: o refresh token só vale uma vez. Nesta aba, quem chega
// depois recebe a mesma promessa; entre abas, o navigator.locks forma uma fila
export function renovarSessao(): Promise<Usuario | null> {
  renovacao ??= (async () =>
    // Sem navigator.locks (http fora do localhost), renova sem a fila entre abas
    navigator.locks ? await navigator.locks.request('dashpulse-refresh', pedirRenovacao) : await pedirRenovacao())()
    .finally(() => {
      renovacao = null
    })
  return renovacao
}

// Devolve o usuário ou, se a conta pede o código, a etapa que falta
export async function entrar(email: string, senha: string): Promise<Usuario | EtapaCodigo> {
  const resposta = await requisitar<Sessao | EtapaCodigo>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, senha }),
  })
  return 'etapa' in resposta ? resposta : abrirSessao(resposta)
}

export const confirmarCodigo = async (desafio: string, codigo: string, lembrar: boolean): Promise<Usuario> =>
  abrirSessao(await requisitar<Sessao>('/auth/login/codigo', { method: 'POST', body: JSON.stringify({ desafio, codigo, lembrar }) }))

export const reenviarCodigo = (desafio: string) =>
  requisitar<{ enviado: boolean }>('/auth/login/reenviar', { method: 'POST', body: JSON.stringify({ desafio }) })

// Para as rotas protegidas. No 401, renova a sessão e tenta mais uma vez
async function comSessao<T>(fazer: () => Promise<T>): Promise<T> {
  const tokenUsado = accessToken
  try {
    return await fazer()
  } catch (erro) {
    if (!(erro instanceof ApiError) || erro.status !== 401) throw erro
    // Se o token já mudou, outra chamada renovou: basta repetir
    if (accessToken === tokenUsado && !(await renovarSessao())) {
      encerrarNestaAba()
      throw erro
    }
    return fazer()
  }
}

export const chamarApi = <T>(caminho: string, init?: RequestInit) => comSessao(() => requisitar<T>(caminho, init))

// Envia um arquivo: ele é o corpo inteiro. O nome vai codificado porque cabeçalho HTTP não aceita acento
export const enviarParaApi = <T>(caminho: string, arquivo: File, formato: string) =>
  chamarApi<T>(caminho, {
    method: 'POST',
    headers: { 'Content-Type': formato, 'X-Nome-Arquivo': encodeURIComponent(arquivo.name) },
    body: arquivo,
  })

// Para arquivo: a resposta é o próprio conteúdo, sem o envelope
export const baixarDaApi = (caminho: string) => comSessao(async () => (await pedir(caminho)).blob())

// Se a API não responder, o erro sobe: o cookie continua valendo e a pessoa não saiu
export async function sair(): Promise<void> {
  try {
    await chamarApi('/auth/logout', { method: 'POST' })
  } catch (erro) {
    // 401: a sessão já tinha acabado
    if (!(erro instanceof ApiError) || erro.status !== 401) throw erro
  }
  encerrarNestaAba()
  abas.postMessage('saiu')
}

// A resposta é a mesma, exista o e-mail ou não
export const esqueciSenha = (email: string) =>
  requisitar<null>('/auth/esqueci-senha', { method: 'POST', body: JSON.stringify({ email }) })

// Pelo link do e-mail, sem sessão
export const definirSenha = (token: string, novaSenha: string) =>
  requisitar<void>('/auth/definir-senha', { method: 'POST', body: JSON.stringify({ token, novaSenha }) })

// A troca derruba as sessões: a API devolve uma nova para esta continuar
export async function trocarSenha(senhaAtual: string, novaSenha: string): Promise<void> {
  abrirSessao(await chamarApi<Sessao>('/auth/senha', { method: 'POST', body: JSON.stringify({ senhaAtual, novaSenha }) }))
}
