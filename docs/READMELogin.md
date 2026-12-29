# Passo 1: Login — Etapas Implementadas

## Objetivo
Documentar, passo a passo, o que foi implementado no módulo de login até o momento:
1. **Modelo de Dados** — estrutura do usuário no banco (Prisma)
2. **Validação de Entrada** — schema de validação com Zod
3. **Hash real de senha** — comparação e geração com bcrypt
4. **Token JWT assinado** — geração de token de acesso com jsonwebtoken
5. **Conexão com banco real** — repositório usando `pg` (node-postgres) e seed automatizado

Este documento serve para análise prévia do que já está pronto e como testar o login completo.

> **Status:** ✅ **Login funcional com banco de dados real**. O repositório está conectado ao PostgreSQL via `pg`, as migrações Prisma 8 criaram as tabelas, e o seed cria o usuário admin automaticamente. O token já é verificado nas rotas protegidas, veja [READMEmiddleware.md](READMEmiddleware.md).

> **⚠️ O Prisma 8 RC não publica `@prisma/client` v8 no npm** (só até v7). Por isso, o repositório usa `pg` (node-postgres) diretamente para operações de leitura/escrita, enquanto o Prisma 8 é usado apenas para contrato e migrações (`prisma contract emit`, `prisma db migrate`).

---

## Etapas Implementadas

### Etapa 1 — Modelo de Dados (Usuário)

O model `Usuario` já está definido no arquivo `backend/prisma/schema.prisma`:

| Campo | Tipo | Restrição | Observação |
|---|---|---|---|
| `id` | Int | `@id @default(autoincrement())` | Chave primária |
| `email` | String | `@unique` | Obrigatório, único |
| `senhaHash` | String | Opcional | Senha armazenada em hash (bcrypt). Vazio: convite ainda não aceito, veja [READMEusuario.md](READMEusuario.md) |
| `perfil` | Enum `Perfil` | Obrigatório | Valores: ADMIN, FINANCEIRO, RH, FUNCIONARIO, GESTOR |
| `ativo` | Boolean | `@default(true)` | Indica se o usuário está ativo |
| `criadoEm` | DateTime | `@default(now())` | Data de criação automática |
| `colaborador` | Colaborador? | Opcional | Relação 1:1 com Colaborador |

> O schema já estava presente no projeto e foi validado para o uso no login. Nenhuma alteração foi necessária no `schema.prisma`.
>
> **Migração Prisma 8**: As tabelas foram criadas via `prisma db migrate` (Prisma 8 usa contracts + migrações em TypeScript). O comando `prisma contract emit` gera o `schema.json` e `schema.d.ts` que o ORM usa em runtime.

---

### Etapa 2 — Validação de Entrada (Zod)

Arquivo: `backend/src/modules/auth/dto/login.dto.ts`

Foi criado o schema Zod que valida:

- `email`: deve ser um formato de e-mail válido
- `senha`: mínimo 6 caracteres

Tipos gerados automaticamente:
- `LoginInput` — dados de entrada (email + senha)
- `LoginOutput` — dados de saída (accessToken + dados do usuário)

Exemplo de uso no serviço:
```ts
const resultado = LoginSchema.safeParse(dados);
if (!resultado.success) {
  throw new AuthError("VALIDACAO_INVALIDA", "Dados de entrada inválidos");
}
```

---

### Etapa 3 — Hash Real de Senha com bcrypt

Arquivo: `backend/src/modules/auth/providers/hash.provider.ts`

Foi instalada a dependência `bcrypt` (e `@types/bcrypt` como devDependency) e o `HashProvider` foi reescrito para usar bcrypt de verdade:

| Método | Descrição |
|---|---|
| `comparar(senha, hash)` | Compara senha em texto plano com um hash bcrypt armazenado |
| `gerarHash(senha)` | Gera um hash bcrypt a partir de senha em texto plano (saltRounds = 10) |

**Fluxo no login:**
1. O usuário informa email e senha
2. O serviço busca o usuário pelo email no banco
3. Chama `hashProvider.comparar(senhaDigitada, usuario.senhaHash)`
4. Se bcrypt retornar `true`, a senha está correta
5. Se retornar `false`, lança erro de credenciais inválidas (sem revelar se o email existe)

**Por que bcrypt?**
- Senhas nunca são armazenadas em texto plano
- O hash inclui salt automático, protegendo contra tabelas arco-íris
- A comparação é segura contra timing attacks

> O método `gerarHash` é usado no script de seed (`prisma/seed.ts`) para criar o usuário admin com senha hasheada automaticamente.

---

### Etapa 4 — Token JWT Assinado

Arquivo: `backend/src/modules/auth/providers/token.provider.ts`

Foi instalada a dependência `jsonwebtoken` (já estava no package.json) e o `TokenProvider` foi reescrito para usar JWT de verdade:

- Usa `jsonwebtoken.sign(payload, secret, { expiresIn })`
- O `secret` vem da variável de ambiente `JWT_SECRET`, obrigatória e com pelo menos 32 caracteres (não há valor reserva)
- `verificarToken` confere assinatura (HS256), expiração e formato do payload
- O `expiresIn` padrão é `15m`; a sessão continua pelo refresh token (Etapa 6)
- O payload contém: `id`, `email`, `perfil` do usuário

**Variável de ambiente necessária:**
Adicionada ao `backend/.env.example`:
```env
JWT_SECRET="sua_chave_secreta_aqui"
```

O valor de exemplo precisa ser trocado, porque é curto demais para passar na validação. Para gerar:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

> Em produção, essa chave deve ser forte e armazenada fora do código (variável de ambiente do servidor).

---

### Etapa 6 — Sessão com refresh token

O login entrega dois tokens:

| Token | Formato | Validade | Onde vai |
|---|---|---|---|
| Acesso | JWT | 15 minutos | Corpo da resposta; depois, header `Authorization` |
| Refresh | 32 bytes aleatórios | 7 dias, renovados a cada uso, até 30 dias desde o login | Cookie `refreshToken` (`HttpOnly; Secure; SameSite=Strict; Path=/api/auth`) |

O banco guarda só o hash SHA-256 do refresh token, na tabela `SessaoRefresh` (`usuarioId`, `tokenHash`, `versaoSessao`, `expiraEm`, `iniciadaEm`, `usadoEm`, `criadoEm`). Cada login cria uma linha, então vários dispositivos ficam logados ao mesmo tempo. As linhas vencidas do usuário são apagadas no login seguinte.

**Renovação (`POST /api/auth/refresh`).** O `AuthService.renovar` confere, nesta ordem, e qualquer falha responde o mesmo `401`:

1. Há cookie e o hash existe no banco.
2. O usuário está ativo e a `versaoSessao` é a mesma da emissão. Logout, seed, definição ou troca de senha e mudanças feitas pelo admin revogam os refresh tokens por aqui.
3. A sessão não expirou.
4. O token ainda não foi usado. Se foi há **mais de 10s**, alguém tem uma cópia: todas as sessões do usuário são encerradas e a auditoria grava `TOKEN_REUTILIZADO` com o IP. Se foi há menos de 10s (duas abas renovando juntas), só o `401`.
5. O token é marcado como usado e o novo é criado, na mesma transação.

A falha não apaga o cookie: numa renovação simultânea, o `401` de uma aba apagaria o cookie que a outra acabou de receber.

**Para o front-end:**

- Faça uma renovação por vez, e repita a requisição que deu `401` depois dela.
- Chame a API pela mesma origem (proxy do Vite em desenvolvimento, em produção a própria API entrega as telas), senão o cookie não é enviado.

**Limitações:**

- Prazo máximo: 30 dias desde o login (`iniciadaEm`). Quem renova antes de 7 dias continua logado até lá; depois, entra de novo.
- Se a resposta da renovação se perder na rede e o cliente tentar de novo depois de 10s com o cookie antigo, isso conta como reutilização e encerra as sessões.
- O logout encerra todos os dispositivos; não há como sair de um só.
- O cookie é `Secure`: o navegador não o guarda em `http://` fora do `localhost` (o Safari, nem no `localhost`).

---

### Etapa 7 — Código por e-mail

Para ADMIN, RH e FINANCEIRO, e para quem ligar a opção, a senha certa ainda não abre a sessão: falta o código enviado por e-mail. Regras, rotas e limites estão em [READMEsegundofator.md](READMEsegundofator.md).

---

## Estrutura de Pastas

```
backend/src/modules/auth/
├── dto/login.dto.ts          # Validação Zod + tipos (Etapa 2)
├── interfaces/auth.interfaces.ts  # Contratos (ISP/DIP)
├── providers/hash.provider.ts     # Hash real com bcrypt (Etapa 3)
├── providers/token.provider.ts    # Token JWT assinado (Etapa 4)
├── providers/refresh-token.provider.ts  # Gera o refresh token e o hash (Etapa 6)
├── repositories/usuario.repository.ts  # Acesso a dados via pg (Etapa 5)
├── repositories/sessao.repository.ts   # Sessões de refresh (Etapa 6)
├── repositories/segundo-fator.repository.ts  # Códigos e aparelhos lembrados (Etapa 7)
├── services/auth.service.ts   # Orquestração do login e da renovação
├── services/segundo-fator.service.ts  # Código por e-mail (Etapa 7)
├── controllers/auth.controller.ts  # Camada HTTP
├── middlewares/               # autenticar e autorizar
└── routes/auth.routes.ts      # login, código, refresh, me, logout e senhas

backend/src/
├── config/env.ts                       # Validação das variáveis de ambiente
├── shared/errors/app-error.ts          # Erro com status HTTP
└── shared/middlewares/error-handler.ts # Tratamento global de erros
```

Arquivos modificados:
- `backend/src/server.ts` — registra `authRoutes()` em `/api/auth`
- `backend/package.json` — dependências: `@prisma/orm-postgres` v8 RC, `bcrypt`, `jsonwebtoken`, `pg`, `@types/pg`, `@types/bcrypt`; scripts: `prisma:generate`, `prisma:migrate`, `prisma:seed`
- `backend/.env.example` — adiciona `JWT_SECRET`
- `backend/prisma.config.ts` — configuração Prisma 8 com `@prisma/orm-postgres`
- `backend/prisma/seed.ts` — **novo**: script de seed cria usuário admin via `pg`
- `backend/src/modules/auth/repositories/usuario.repository.ts` — usa `pg` (node-postgres) para busca real no banco

---

## Métodos e Ferramentas Utilizadas

| Etapa | Método / Ferramenta | Descrição |
|---|---|---|
| Modelo de Dados | Prisma 8 ORM (schema.prisma) | Define tabela `Usuario` e enum `Perfil`; contracts + migrações TS |
| Validação de Entrada | Zod v4 | Valida formato de e-mail e tamanho mínimo da senha |
| Hash de Senha | bcrypt | Compara e gera hashes seguros de senha |
| Token de Acesso | jsonwebtoken (JWT) | Gera token assinado com expiração |
| Repositório (banco real) | pg (node-postgres) | Query SQL direta via `Pool` — Prisma 8 RC não tem `@prisma/client` v8 publicado |
| Migração | Prisma 8 `db migrate` | Aplica migrações TypeScript geradas a partir do contract |
| Seed | TypeScript + pg + bcrypt | Cria usuário admin com senha hasheada (`npm run prisma:seed`) |
| Serviço de Autenticação | TypeScript | `AuthService` orquestra validação → busca → comparação → token |

---

## Princípios SOLID Aplicados

| Princípio | Como foi aplicado |
|---|---|
| **SRP** | Cada classe tem uma única responsabilidade: `UsuarioRepository` (dados), `AuthService` (fluxo de auth), `AuthController` (HTTP), `HashProvider` (bcrypt), `TokenProvider` (JWT) |
| **OCP** | `HashProvider` e `TokenProvider` estão isolados — podem ser trocados (ex: argon2, outra estratégia de token) sem alterar o `AuthService` |
| **LSP** | Qualquer implementação de `IUsuarioRepository`, `IHashProvider` ou `ITokenProvider` pode substituir a atual sem quebrar o serviço |
| **ISP** | Interfaces enxutas: `IUsuarioRepository` (`buscarPorEmail`, `buscarPorId`), `IHashProvider` (`comparar`, `gerarHash`), `ITokenProvider` (`gerarToken`, `verificarToken`). O middleware pede só o método que usa, com `Pick` |
| **DIP** | `AuthService` depende de interfaces (abstrações), injetadas pelo construtor, não de implementações concretas |

---

## Fluxo Completo do Login

```
1. Requisição HTTP POST /api/auth/login
   └── Body: { email, senha }

2. Validação de entrada (Zod)
   └── Email válido? Senha >= 6 caracteres?

3. Busca usuário por email (UsuarioRepository)
   └── E-mail sem espaços nas pontas e em minúsculas

4. Compara senha (HashProvider + bcrypt)
   └── bcrypt.compare(senhaDigitada, senhaHashArmazenado)
   └── Compara mesmo sem usuário, para o tempo de resposta não revelar se o e-mail existe

5. Verifica se o usuário está ativo
   └── Só depois da senha correta

6. Confere se a conta pede o código (SegundoFatorService)
   └── Pede, e o aparelho não está lembrado: envia o código e responde 200 com
       { etapa: "CODIGO", desafio, enviado }. Os passos 7 a 9 só ocorrem no
       POST /api/auth/login/codigo, com o código certo

7. Abre a sessão (SessaoRepository)
   └── Gera o refresh token e grava só o hash

8. Gera token JWT (TokenProvider + jsonwebtoken)
   └── sign({ id, email, perfil, v }, JWT_SECRET, { expiresIn: "15m" })

9. Resposta HTTP 200
   └── { ok: true, data: { accessToken, usuario: { id, email, perfil } } }
   └── Set-Cookie: refreshToken
```

---

## O que já está funcionando

- Rota `POST /api/auth/login` registrada e compilando
- Validação de entrada com Zod
- Hash real de senha com bcrypt
- Token JWT assinado com jsonwebtoken
- Variável de ambiente `JWT_SECRET` documentada
- **Repositório conectado ao PostgreSQL real via `pg` (node-postgres)**
- **Migrações Prisma 8 aplicadas** — tabelas `Usuario`, `Cargo`, `Colaborador`, `LogAuditoria` criadas
- **Seed automatizado** — `npm run prisma:seed` cria usuário `admin@empresa.com` / `123456` (perfil ADMIN)
- **Contrato Prisma 8 emitido** — `prisma/schema.json` e `prisma/schema.d.ts` gerados
- Limite geral de 600 pedidos por minuto por IP em `/api` (`429`), e o `/saude` consulta o banco no máximo uma vez a cada 5 segundos
- As tentativas de login e de senha são contadas no banco (`LimiteTentativa`), para valer em todas as instâncias; a chave é um código, sem e-mail nem IP
- Limite de tentativas falhas de login a cada 15 minutos: 5 por conta em cada IP, 30 por IP e 20 por conta, somando todos os IPs
- Validação das variáveis de ambiente e tratamento global de erros
- Middlewares `autenticar` e `autorizar`, e a rota protegida `GET /api/auth/me`
- Sessão com refresh token e `POST /api/auth/refresh` (RF02)
- Código por e-mail na segunda etapa do login (RF45)

---

## O que ainda falta (dentro do Passo 1)

| Item | Status | Observação |
|---|---|---|
| Middleware de perfil/permissão | ✅ **Feito** | Veja [READMEmiddleware.md](READMEmiddleware.md) |
| Rota `/logout` | ✅ **Feito** | `POST /api/auth/logout`; veja [READMEmiddleware.md](READMEmiddleware.md) |
| Criação do usuário Admin (seed) | ✅ **Feito** | `npm run prisma:seed` cria usuário automaticamente |
| Registro de LogAuditoria no login | ✅ **Feito** | `LOGIN`, `LOGIN_FALHOU` (só e-mail existente), `LOGOUT` e `TOKEN_REUTILIZADO`, com o IP |
| Sessão com refresh token | ✅ **Feito** | Etapa 6 |
| Segundo fator no login | ✅ **Feito** | Etapa 7 |
| Trocar `pg` por `@prisma/client` v8 | ⏳ Aguardando | Prisma 8 RC não publica client v8; migração quando estiver estável |

---

## Como testar (Passo a Passo)

### Divisão dos comandos

| Tipo | Quando usar |
|------|-------------|
| **Primeira vez (setup)** | Uma única vez após clonar o projeto |
| **Todo dia (recorrente)** | Sempre que quiser testar no Postman |

---

### PRIMEIRA VEZ — Setup Inicial (fazer apenas 1x)

#### 1. Pré-requisitos
Tenha instalado:
- [Node.js](https://nodejs.org) (versão LTS)
- [Docker Desktop](https://www.docker.com/products/docker-desktop)
- [Postman](https://www.postman.com) (ou qualquer cliente HTTP)

#### 2. Subir o banco de dados com Docker
Na raiz do projeto:
```bash
docker compose up -d
docker compose ps
```
Confirme que o container PostgreSQL está rodando (status **Up**, porta 5432).

#### 3. Instalar dependências e configurar ambiente
```bash
cd backend
npm install
copy .env.example .env
```

#### 4. Gerar contrato Prisma 8 e aplicar migrações
```bash
npm run prisma:generate    # prisma contract emit
npm run prisma:migrate     # prisma db migrate
```

#### 5. Criar usuário admin (seed automatizado)
```bash
npm run prisma:seed
```
✅ Saída esperada:
```
✅ Usuário de teste criado/atualizado:
   E-mail: admin@empresa.com
   Perfil: ADMIN
   Senha (texto plano): 123456
```

---

### TODO DIA — Para testar no Postman

```bash
# 1. Garantir que o banco está rodando
docker compose up -d

# 2. Iniciar a API
cd backend
npm run start:dev
```
> Mantenha este terminal aberto enquanto testa.

---

### Testar no Postman

| # | Teste | Método | URL | Body (raw → JSON) |
|---|-------|--------|-----|-------------------|
| 1 | Health Check | `GET` | `http://localhost:3333/saude` | *(vazio)* |
| 2 | **Login - Sucesso** | `POST` | `http://localhost:3333/api/auth/login` | `{"email":"admin@empresa.com","senha":"123456"}` |
| 3 | Login - Senha errada | `POST` | `http://localhost:3333/api/auth/login` | `{"email":"admin@empresa.com","senha":"errada"}` |
| 4 | Login - Usuário inexistente | `POST` | `http://localhost:3333/api/auth/login` | `{"email":"naoexiste@x.com","senha":"123456"}` |
| 5 | Login - Dados inválidos | `POST` | `http://localhost:3333/api/auth/login` | `{"email":"invalido","senha":"123"}` |
| 6 | **Login - Código** | `POST` | `http://localhost:3333/api/auth/login/codigo` | `{"desafio":"<do teste 2>","codigo":"<do terminal da API>"}` |
| 7 | Usuário logado | `GET` | `http://localhost:3333/api/auth/me` | *(vazio, com `Authorization: Bearer <accessToken>`)* |

**Respostas esperadas:**

| Teste | Status | Resposta (resumo) |
|-------|--------|-------------------|
| 1 | `200` | `{ "ok": true }` |
| 2 | `200` | `{ "ok": true, "data": { "etapa": "CODIGO", "desafio": "...", "enviado": true } }` |
| 3 | `401` | `{ "ok": false, "error": "E-mail ou senha inválidos." }` |
| 4 | `401` | `{ "ok": false, "error": "E-mail ou senha inválidos." }` |
| 5 | `400` | `{ "ok": false, "error": "Dados de entrada inválidos." }` |
| 6 | `200` | `{ "ok": true, "data": { "accessToken": "...", "usuario": { "id": 1, "email": "admin@empresa.com", "perfil": "ADMIN" } } }` |
| 7 | `200` | `{ "ok": true, "data": { "id": 1, "email": "admin@empresa.com", "perfil": "ADMIN" } }` |

Depois de 5 tentativas falhas em 15 minutos na mesma conta, o login dela responde `429` naquele IP; os colegas continuam entrando. Usuário desativado com a senha correta recebe `401` "Usuário inativo. Entre em contato com o administrador.".

**Usuário de teste padrão:**
| Campo | Valor |
|-------|-------|
| **Email** | `admin@empresa.com` |
| **Senha** | `123456` |
| **Perfil** | `ADMIN` |

---

### Resumo rápido (para colar no terminal)

**Primeira vez:**
```bash
cd C:\Users\gutit\DashPulse
docker compose up -d
cd backend
npm install
copy .env.example .env
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

**Todo dia:**
```bash
docker compose up -d
cd backend && npm run start:dev
```

---

## Próximos Passos (Passo 2)

- CRUD de Cargos e Colaboradores
- Registro na tabela `LogAuditoria`

---

*Este documento faz parte da série de passos para implementação do DashPulse. Cada passo pode ser desenvolvido em branch separada seguindo as regras de versionamento do projeto.*