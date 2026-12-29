import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const usuario = { id: 1, email: 'admin@empresa.com', perfil: 'ADMIN' }
const ok = (data: unknown) => Response.json({ ok: true, data })
const falha = (status: number) => Response.json({ ok: false, error: 'falhou' }, { status })
const sessao = (accessToken: string) => ok({ accessToken, usuario })

const fetchFalso = vi.fn<typeof fetch>()
let api: typeof import('../src/api/api')

// Cada teste importa o módulo de novo, para começar sem token
beforeEach(async () => {
  vi.resetModules()
  fetchFalso.mockReset()
  vi.stubGlobal('fetch', fetchFalso)
  api = await import('../src/api/api')
})
afterEach(() => vi.unstubAllGlobals())

const caminhos = () => fetchFalso.mock.calls.map(([url]) => url)
const autorizacao = (chamada: number) => new Headers(fetchFalso.mock.calls[chamada][1]?.headers).get('Authorization')

test('pedidos de renovação simultâneos fazem uma requisição só', async () => {
  fetchFalso.mockImplementation(async () => sessao('t1'))
  const [a, b] = await Promise.all([api.renovarSessao(), api.renovarSessao()])
  expect(a).toEqual(usuario)
  expect(b).toEqual(usuario)
  expect(fetchFalso).toHaveBeenCalledTimes(1)
})

test('sem sessão, a renovação devolve null', async () => {
  fetchFalso.mockResolvedValueOnce(falha(401))
  await expect(api.renovarSessao()).resolves.toBeNull()
})

test('API fora do ar não é tratada como falta de sessão', async () => {
  fetchFalso.mockResolvedValueOnce(new Response('', { status: 502 }))
  await expect(api.renovarSessao()).rejects.toMatchObject({ status: 502 })
})

test('falha de rede vira ApiError com status 0', async () => {
  fetchFalso.mockRejectedValueOnce(new TypeError('fetch failed'))
  await expect(api.entrar('a@b.com', '123456')).rejects.toMatchObject({ status: 0 })
})

test('no 401, renova e repete com o token novo', async () => {
  fetchFalso
    .mockResolvedValueOnce(sessao('velho'))
    .mockResolvedValueOnce(falha(401))
    .mockResolvedValueOnce(sessao('novo'))
    .mockResolvedValueOnce(ok([]))
  await api.entrar('a@b.com', '123456')
  await expect(api.chamarApi('/cargos')).resolves.toEqual([])
  expect(caminhos()).toEqual(['/api/auth/login', '/api/cargos', '/api/auth/refresh', '/api/cargos'])
  expect(autorizacao(3)).toBe('Bearer novo')
})

test('com o código pendente, o login devolve a etapa e ainda não há token', async () => {
  const etapa = { etapa: 'CODIGO', desafio: 'd1', enviado: true }
  fetchFalso.mockResolvedValueOnce(ok(etapa)).mockResolvedValueOnce(ok({ enviado: false }))
  await expect(api.entrar('a@b.com', '123456')).resolves.toEqual(etapa)
  await expect(api.reenviarCodigo('d1')).resolves.toEqual({ enviado: false })
  expect(caminhos()).toEqual(['/api/auth/login', '/api/auth/login/reenviar'])
  expect(autorizacao(1)).toBeNull()
})

test('o código certo abre a sessão', async () => {
  fetchFalso.mockResolvedValueOnce(sessao('t1')).mockResolvedValueOnce(ok([]))
  await expect(api.confirmarCodigo('d1', '012345', true)).resolves.toEqual(usuario)
  expect(JSON.parse(fetchFalso.mock.calls[0][1]?.body as string)).toEqual({ desafio: 'd1', codigo: '012345', lembrar: true })
  await api.chamarApi('/cargos')
  expect(autorizacao(1)).toBe('Bearer t1')
})

test('código errado não tenta renovar a sessão', async () => {
  fetchFalso.mockResolvedValueOnce(falha(401))
  await expect(api.confirmarCodigo('d1', '000000', false)).rejects.toMatchObject({ status: 401 })
  expect(fetchFalso).toHaveBeenCalledTimes(1)
})

test('quando a renovação falha, avisa que a sessão acabou', async () => {
  fetchFalso.mockImplementation(async () => falha(401))
  const aviso = vi.fn()
  api.aoEncerrarSessao(aviso)
  await expect(api.chamarApi('/cargos')).rejects.toMatchObject({ status: 401 })
  expect(aviso).toHaveBeenCalledTimes(1)
})

test('sair esquece o token', async () => {
  fetchFalso
    .mockResolvedValueOnce(sessao('t1'))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(ok([]))
  await api.entrar('a@b.com', '123456')
  await api.sair()
  await api.chamarApi('/cargos')
  expect(autorizacao(2)).toBeNull()
})

test('se o logout não chega à API, o erro sobe e a sessão continua', async () => {
  fetchFalso.mockResolvedValueOnce(sessao('t1')).mockRejectedValueOnce(new TypeError('fetch failed'))
  const aviso = vi.fn()
  api.aoEncerrarSessao(aviso)
  await api.entrar('a@b.com', '123456')
  await expect(api.sair()).rejects.toMatchObject({ status: 0 })
  expect(aviso).not.toHaveBeenCalled()
})

test('no envio de arquivo, o tipo informado é mantido', async () => {
  fetchFalso.mockResolvedValueOnce(ok({}))
  await api.chamarApi('/anexos', { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: 'x' })
  expect(new Headers(fetchFalso.mock.calls[0][1]?.headers).get('Content-Type')).toBe('application/pdf')
})

test('o download devolve o arquivo, renovando a sessão se preciso', async () => {
  fetchFalso
    .mockResolvedValueOnce(falha(401))
    .mockResolvedValueOnce(sessao('novo'))
    .mockResolvedValueOnce(new Response('%PDF-1.7'))
  const arquivo = await api.baixarDaApi('/anexos/1/arquivo')
  await expect(arquivo.text()).resolves.toBe('%PDF-1.7')
  expect(autorizacao(2)).toBe('Bearer novo')
})

test('download recusado traz a mensagem da API', async () => {
  fetchFalso.mockResolvedValueOnce(falha(404))
  await expect(api.baixarDaApi('/anexos/9/arquivo')).rejects.toMatchObject({ status: 404, message: 'falhou' })
})

test('depois de trocar a senha, passa a usar o token novo', async () => {
  fetchFalso
    .mockResolvedValueOnce(sessao('velho'))
    .mockResolvedValueOnce(sessao('novo'))
    .mockResolvedValueOnce(ok([]))
  await api.entrar('a@b.com', '123456')
  await api.trocarSenha('123456', 'senha-nova-1')
  await api.chamarApi('/cargos')
  expect(autorizacao(2)).toBe('Bearer novo')
})
