# Middlewares de autenticação e autorização

O login já gera um token JWT, mas nenhuma rota verifica esse token. Esta pasta resolve isso (RF02 e RF03), com dois middlewares:

- **`autenticar`**: quem é você? Se não for possível saber, responde `401`.
- **`autorizar`**: você pode fazer isso? Se o seu perfil não pode, responde `403`.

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

Os erros são lançados como `AppError` e respondidos pelo error handler global (`src/shared/middlewares/error-handler.ts`), no formato `{ ok: false, error }`.

## Decisões

1. **O perfil vem do banco, não do token.** O token vale 24h; lendo do banco, desativar ou rebaixar um usuário tem efeito na requisição seguinte.
2. **ADMIN não passa automaticamente.** Se o ADMIN pode acessar, ele aparece na lista: `autorizar("ADMIN", "RH")`.
3. **"Funcionário só vê os próprios dados" não fica aqui.** O middleware não sabe de quem é cada registro. Essa checagem pertence ao service de cada módulo (RF42).

## Etapas

Cada etapa é um commit e compila sozinha.

- [ ] **Etapa 1: verificação de token e busca de usuário**
  - `interfaces/auth.interfaces.ts`: tipo `Perfil` com os 5 perfis, `verificarToken` e `buscarPorId`
  - `providers/token.provider.ts`: valida assinatura (HS256), expiração e formato do payload
  - `repositories/usuario.repository.ts`: busca o usuário pelo id, sem o `senhaHash`
  - Commit: `feat: adiciona verificação de token e busca de usuário por id`

- [ ] **Etapa 2: middleware `autenticar`**
  - `middlewares/autenticar.middleware.ts`: lê o token, verifica, confere se o usuário está ativo e preenche `req.usuario`
  - Commit: `feat: adiciona middleware de autenticação`

- [ ] **Etapa 3: middleware `autorizar`**
  - `middlewares/autorizar.middleware.ts`: recebe os perfis permitidos e bloqueia os demais
  - Commit: `feat: adiciona middleware de autorização por perfil`

- [ ] **Etapa 4: primeira rota protegida**
  - `routes/auth.routes.ts`: liga o middleware e cria `GET /api/auth/me`
  - Commit: `feat: adiciona rota protegida /api/auth/me`

## Como usar (depois de pronto)

```ts
router.get("/",       autenticar, autorizar("ADMIN", "RH", "GESTOR"), controller.listar);
router.post("/",      autenticar, autorizar("ADMIN", "RH"),           controller.criar);
router.delete("/:id", autenticar, autorizar("ADMIN"),                 controller.remover);
```

## Como testar

| Situação | Esperado |
|---|---|
| Sem o header `Authorization` | 401 |
| Token adulterado ou expirado | 401 |
| Token válido de usuário desativado | 401 |
| Token válido, perfil fora da lista | 403 |
| Token válido, perfil permitido | 200 |

## Fora do escopo

- Logout (invalidação do token)
- Registro do login em `LogAuditoria`
