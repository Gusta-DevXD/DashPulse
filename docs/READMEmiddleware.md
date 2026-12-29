# Middlewares de autenticação e autorização

O login gera um token JWT. Os middlewares são o que confere esse token e o perfil do usuário em cada requisição feita depois do login (RF02 e RF03).

São dois:

- **`autenticar`**: quem é você? Se não for possível saber, responde `401`.
- **`autorizar`**: você pode fazer isso? Se o seu perfil não pode, responde `403`.

Um middleware é uma função que roda **antes** do controller. Ele pode deixar a requisição seguir (`next()`) ou parar ela ali, lançando um erro.

## Fluxo

```
Requisição com  Authorization: Bearer <token>
          │
          ▼
     autenticar        token presente, assinatura válida, não expirado,
          │            usuário existe e está ativo  ──── não ──▶ 401
          │  req.usuario = { id, email, perfil }
          ▼
  autorizar(...perfis)  o perfil está na lista?  ──────── não ──▶ 403
          │
          ▼
      controller
```

## Arquivos

Tudo fica em `backend/src/modules/auth/`, exceto o tratamento de erros, que é compartilhado.

| Arquivo | Responsabilidade |
|---|---|
| `interfaces/auth.interfaces.ts` | Tipos (`Perfil`, `UsuarioAutenticado`, `TokenPayload`) e contratos do repository e do token provider |
| `providers/token.provider.ts` | Gera e verifica o JWT |
| `repositories/usuario.repository.ts` | Busca o usuário no banco, por e-mail (login) ou por id (middleware) |
| `middlewares/autenticar.middleware.ts` | Identifica o usuário e preenche `req.usuario` |
| `middlewares/autorizar.middleware.ts` | Confere se o perfil de `req.usuario` pode acessar a rota |
| `controllers/auth.controller.ts` | `login`, `refresh`, `me` e `logout`; grava e apaga o cookie |
| `routes/auth.routes.ts` | Define as rotas de autenticação e os limites de tentativas |
| `src/shared/errors/app-error.ts` | Erro com status HTTP, usado pelos middlewares |
| `src/shared/middlewares/error-handler.ts` | Transforma o erro lançado na resposta `{ ok: false, error }` |

## Funcionamento passo a passo

### 1. O usuário consegue o token

`POST /api/auth/login` é pública. Com e-mail e senha corretos, a resposta traz o token. Se a conta pede o código por e-mail, ele só vem depois, em `POST /api/auth/login/codigo` ([READMEsegundofator.md](READMEsegundofator.md)):

```json
{
  "ok": true,
  "data": {
    "accessToken": "eyJhbGciOi...",
    "usuario": { "id": 1, "email": "admin@empresa.com", "perfil": "ADMIN" }
  }
}
```

O token é assinado com o `JWT_SECRET` e vale 15 minutos. Junto vai o cookie `refreshToken`, que o `POST /api/auth/refresh` troca por um token novo (veja a Etapa 6 em [READMELogin.md](READMELogin.md)). Os middlewares só olham o token de acesso.

### 2. O cliente envia o token

Em toda rota protegida, o token vai no header:

```
Authorization: Bearer eyJhbGciOi...
```

### 3. O `autenticar` identifica o usuário

1. Lê o token do header. Se não houver, ou não vier com `Bearer`: `401 Token não informado.`
2. Chama `tokenProvider.verificarToken(token)`, que confere:
   - a assinatura, com o `JWT_SECRET`
   - o algoritmo, fixo em HS256
   - a expiração (`exp` é obrigatório)
   - se o payload tem um `id` válido

   Qualquer falha: `401 Token inválido ou expirado.`
3. Chama `usuarioRepository.buscarPorId(id)`. Se o usuário não existe ou está inativo: `401 Token inválido ou expirado.`
4. Preenche `req.usuario = { id, email, perfil }` com os dados **do banco**.
5. Chama `next()` e a requisição segue.

### 4. O `autorizar` confere o perfil

Recebe a lista de perfis que podem acessar a rota, por exemplo `autorizar("ADMIN", "RH")`.

1. Se `req.usuario` está vazio (o `autenticar` não rodou antes): `401 Não autenticado.`
2. Se o perfil do usuário não está na lista: `403 Você não tem permissão para acessar este recurso.`
3. Se está na lista, chama `next()`.

Não consulta o banco: usa o perfil que o `autenticar` já buscou.

### 5. O controller responde

Só roda se os middlewares deixaram passar, e já pode usar `req.usuario`. Exemplo, o `me`:

```ts
me(req: Request, res: Response): Response {
  return res.status(200).json({ ok: true, data: req.usuario });
}
```

### 6. Se algo deu errado

Os middlewares não montam a resposta de erro. Eles lançam um `AppError(status, codigo, mensagem)`, o Express 5 encaminha o erro (inclusive de função `async`) e o `errorHandler` global responde:

```json
{ "ok": false, "error": "Token inválido ou expirado." }
```

Erros que não são `AppError`, como o banco fora do ar, viram `500 Erro interno do servidor`, com o detalhe só no terminal.

## Respostas possíveis

| Situação | Status | Mensagem |
|---|---|---|
| Sem o header `Authorization`, ou sem `Bearer` | 401 | `Token não informado.` |
| Token adulterado, malformado ou expirado | 401 | `Token inválido ou expirado.` |
| Token válido, usuário apagado ou desativado | 401 | `Token inválido ou expirado.` |
| `autorizar` usado sem o `autenticar` antes | 401 | `Não autenticado.` |
| Token válido, perfil fora da lista | 403 | `Você não tem permissão para acessar este recurso.` |
| Banco fora do ar | 500 | `Erro interno do servidor` |
| Token válido, perfil permitido | — | segue para o controller |

## Rotas atuais

| Rota | Proteção | O que faz |
|---|---|---|
| `POST /api/auth/login` | Pública, com limite de 5 tentativas falhas a cada 15 min | Devolve o token ou pede o código |
| `POST /api/auth/login/codigo` | Pública, identificada pelo desafio do login | Confere o código e devolve o token |
| `POST /api/auth/refresh` | Pública, identificada pelo cookie; limite de 30 falhas a cada 15 min (sem cookie não conta) | Devolve token e cookie novos |
| `GET /api/auth/me` | `autenticar` (qualquer perfil) | Devolve `id`, `email` e `perfil` do usuário logado |
| `POST /api/auth/logout` | `autenticar` (qualquer perfil) | Encerra as sessões do usuário (204) |

## Como usar em uma rota nova

**Toda rota nova é pública até receber o `autenticar`.**

O `autenticar` já vem montado em `modules/auth/autenticar.ts`; é só importar. O `autorizar` também:

```ts
import { autenticar } from "../../auth/autenticar.js";

// Qualquer usuário logado
router.get("/perfil", autenticar, controller.perfil);

// Só alguns perfis. O autenticar vem sempre antes do autorizar
router.get("/",       autenticar, autorizar("ADMIN", "RH", "GESTOR"), controller.listar);
router.post("/",      autenticar, autorizar("ADMIN", "RH"),           controller.criar);
router.delete("/:id", autenticar, autorizar("ADMIN"),                 controller.remover);
```

Os perfis disponíveis são `ADMIN`, `FINANCEIRO`, `RH`, `GESTOR` e `FUNCIONARIO`.

## Decisões

1. **O perfil vem do banco, não do token.** Lendo do banco, desativar ou rebaixar um usuário tem efeito na requisição seguinte.
2. **ADMIN não passa automaticamente.** Se o ADMIN pode acessar, ele aparece na lista: `autorizar("ADMIN", "RH")`.
3. **"Funcionário só vê os próprios dados" não fica no middleware.** Ele não sabe de quem é cada registro. Essa checagem pertence ao service de cada módulo (RF42), senão um usuário pode trocar o id na URL e ver dados de outro.
4. **Mesma mensagem para token inválido, usuário apagado e usuário desativado**, para não revelar o estado da conta.
5. **Dependências por injeção e só com o necessário.** O `autenticar` recebe `verificarToken` e `buscarPorId` via `Pick` das interfaces (DIP e ISP).
6.**Logout por versão.** O token leva `v`, a `versaoSessao` do usuário. O logout soma 1, e todo token com a versão antiga recebe 401, inclusive cópias roubadas. Como a versão é do usuário, sair encerra a sessão em todos os dispositivos. Os refresh tokens guardam a mesma versão, então caem junto. Tokens sem `v` (anteriores a esta regra) são recusados.

## Como testar

Com o banco (`docker compose up -d`) e a API (`npm run start:dev` em `backend/`) rodando:

1. `POST http://localhost:3333/api/auth/login` com `{ "email": "admin@empresa.com", "senha": "123456" }`, copie o `desafio` e envie com o código do terminal da API: `POST /api/auth/login/codigo` com `{ "desafio": "...", "codigo": "..." }`. Copie o `accessToken`.
2. `GET http://localhost:3333/api/auth/me` com o header `Authorization: Bearer <accessToken>`: deve responder `200`.
3. A mesma rota sem o header: deve responder `401`.
4. A mesma rota com um caractere a mais no token: deve responder `401`.

Refresh token (o valor vem no header `Set-Cookie` da resposta do login; envie no header `Cookie: refreshToken=<valor>`):

5. `POST /api/auth/refresh` com o cookie: `200`, com `accessToken` e cookie novos.
6. O mesmo cookie de novo, em menos de 10s: `401`. O cookie novo continua valendo.
7. O cookie antigo depois de 10s: `401`, e a partir daí o cookie novo e o `accessToken` também dão `401`.
8. Faça login de novo, depois `POST /api/auth/logout`: `204`; o `/refresh` com o cookie desse login dá `401`.
9. `/refresh` sem cookie ou com um valor inventado: `401`.

O `403` ainda não tem rota para testar manualmente: nenhuma rota atual usa o `autorizar`.

## Etapas da implementação

- [x] **Etapa 1:** verificação de token e busca de usuário por id
- [x] **Etapa 2:** middleware `autenticar`
- [x] **Etapa 3:** middleware `autorizar`
- [x] **Etapa 4:** primeira rota protegida, `GET /api/auth/me`

## Fora do escopo por enquanto

- Logout de um só dispositivo
