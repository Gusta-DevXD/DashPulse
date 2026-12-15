# Passo 1: Login — Etapas Implementadas na Branch `feat/login`

## Objetivo
Documentar, passo a passo, o que foi implementado no módulo de login até o momento:
1. **Modelo de Dados** — estrutura do usuário no banco (Prisma)
2. **Validação de Entrada** — schema de validação com Zod
3. **Hash real de senha** — comparação e geração com bcrypt
4. **Token JWT assinado** — geração de token de acesso com jsonwebtoken

Este documento serve para análise prévia do que já está pronto e o que ainda falta para completar o login.

> **Aviso:** Nenhum commit foi feito com estas alterações. Elas estão apenas nos arquivos da branch `feat/login`, aguardando sua revisão.

> **⚠️ Só rodar o servidor NÃO é suficiente para testar o login com sucesso.**  
> O servidor inicia e a rota responde, mas como não há usuário cadastrado no banco de dados (e o repositório ainda não está conectado ao Prisma real), qualquer tentativa de login retornará `401 E-mail ou senha inválidos`.  
> Veja a seção **"Como testar"** abaixo para saber exatamente o que fazer.

---

## Etapas Implementadas

### Etapa 1 — Modelo de Dados (Usuário)

O model `Usuario` já está definido no arquivo `backend/prisma/schema.prisma`:

| Campo | Tipo | Restrição | Observação |
|---|---|---|---|
| `id` | Int | `@id @default(autoincrement())` | Chave primária |
| `email` | String | `@unique` | Obrigatório, único |
| `senhaHash` | String | Obrigatório | Senha armazenada em hash (bcrypt) |
| `perfil` | Enum `Perfil` | Obrigatório | Valores: ADMIN, FINANCEIRO, RH, FUNCIONARIO, GESTOR |
| `ativo` | Boolean | `@default(true)` | Indica se o usuário está ativo |
| `criadoEm` | DateTime | `@default(now())` | Data de criação automática |
| `colaborador` | Colaborador? | Opcional | Relação 1:1 com Colaborador |

> O schema já estava presente no projeto e foi validado para o uso no login. Nenhuma alteração foi necessária no `schema.prisma`.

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

> O método `gerarHash` fica disponível para o próximo passo (cadastro de usuário / criação do Admin), mas não é obrigatório para o login funcionar.

---

### Etapa 4 — Token JWT Assinado

Arquivo: `backend/src/modules/auth/providers/token.provider.ts`

Foi instalada a dependência `jsonwebtoken` (já estava no package.json) e o `TokenProvider` foi reescrito para usar JWT de verdade:

- Usa `jsonwebtoken.sign(payload, secret, { expiresIn })`
- O `secret` vem da variável de ambiente `JWT_SECRET` (com fallback para desenvolvimento)
- O `expiresIn` padrão é `24h`
- O payload contém: `id`, `email`, `perfil` do usuário

**Variável de ambiente necessária:**
Adicionada ao `backend/.env.example`:
```env
JWT_SECRET="sua_chave_secreta_aqui"
```

> Em produção, essa chave deve ser forte e armazenada fora do código (variável de ambiente do servidor).

---

## Estrutura de Pastas (Branch `feat/login`)

```
backend/src/modules/auth/
├── dto/login.dto.ts          # Validação Zod + tipos (Etapa 2)
├── interfaces/auth.interfaces.ts  # Contratos (ISP/DIP)
├── providers/hash.provider.ts     # Hash real com bcrypt (Etapa 3)
├── providers/token.provider.ts    # Token JWT assinado (Etapa 4)
├── repositories/usuario.repository.ts  # Acesso a dados do usuário (Etapa 1)
├── services/auth.service.ts   # Orquestração do fluxo de login
├── controllers/auth.controller.ts  # Camada HTTP
└── routes/auth.routes.ts      # Rota POST /api/auth/login
```

Arquivos modificados:
- `backend/src/server.ts` — registra `authRoutes()` em `/api/auth`
- `backend/package.json` — adiciona `bcrypt`, `jsonwebtoken` e `@types/bcrypt`
- `backend/.env.example` — adiciona `JWT_SECRET`

---

## Métodos e Ferramentas Utilizadas

| Etapa | Método / Ferramenta | Descrição |
|---|---|---|
| Modelo de Dados | Prisma ORM (schema.prisma) | Define tabela `Usuario` e enum `Perfil` |
| Validação de Entrada | Zod v4 | Valida formato de e-mail e tamanho mínimo da senha |
| Hash de Senha | bcrypt | Compara e gera hashes seguros de senha |
| Token de Acesso | jsonwebtoken (JWT) | Gera token assinado com expiração |
| Repositório | TypeScript + Prisma pattern | Interface `IUsuarioRepository` com `buscarPorEmail` |
| Serviço de Autenticação | TypeScript | `AuthService` orquestra validação → busca → comparação → token |

---

## Princípios SOLID Aplicados

| Princípio | Como foi aplicado |
|---|---|
| **SRP** | Cada classe tem uma única responsabilidade: `UsuarioRepository` (dados), `AuthService` (fluxo de auth), `AuthController` (HTTP), `HashProvider` (bcrypt), `TokenProvider` (JWT) |
| **OCP** | `HashProvider` e `TokenProvider` estão isolados — podem ser trocados (ex: argon2, outra estratégia de token) sem alterar o `AuthService` |
| **LSP** | Qualquer implementação de `IUsuarioRepository`, `IHashProvider` ou `ITokenProvider` pode substituir a atual sem quebrar o serviço |
| **ISP** | Interfaces enxutas: `IUsuarioRepository` expõe apenas `buscarPorEmail`; `IHashProvider` expõe `comparar`; `ITokenProvider` expõe apenas `gerarToken` |
| **DIP** | `AuthService` depende de interfaces (abstrações), injetadas pelo construtor, não de implementações concretas |

---

## Fluxo Completo do Login (4 etapas)

```
1. Requisição HTTP POST /api/auth/login
   └── Body: { email, senha }

2. Validação de entrada (Zod)
   └── Email válido? Senha >= 6 caracteres?

3. Busca usuário por email (UsuarioRepository)
   └── Usuário existe? Está ativo?

4. Compara senha (HashProvider + bcrypt)
   └── bcrypt.compare(senhaDigitada, senhaHashArmazenado)

5. Gera token JWT (TokenProvider + jsonwebtoken)
   └── sign({ id, email, perfil }, JWT_SECRET, { expiresIn: "24h" })

6. Resposta HTTP 200
   └── { ok: true, data: { accessToken, usuario: { id, email, perfil } } }
```

---

## O que já está funcionando

- Rota `POST /api/auth/login` registrada e compilando
- Validação de entrada com Zod
- Hash real de senha com bcrypt
- Token JWT assinado com jsonwebtoken
- Variável de ambiente `JWT_SECRET` documentada

---

## O que ainda falta (dentro do Passo 1)

| Item | Status | Observação |
|---|---|---|
| Middleware de perfil/permissão | ❌ Pendente | Ainda não foi criado |
| Rota `/logout` | ❌ Pendente | Não implementada nesta etapa |
| Criação do usuário Admin (seed) | ❌ Pendente | Necessário para primeiro acesso; usará `HashProvider.gerarHash` |
| Registro de LogAuditoria no login | ❌ Pendente | Planejado para próxima fase |

---

## Como testar (Passo a Passo)

### 1. O que acontece se você apenas rodar o servidor?

Se você fizer apenas:
```bash
cd backend
npm run start:dev
```

O servidor inicia em `http://localhost:3333`, mas **qualquer tentativa de login retornará `401 E-mail ou senha inválidos`**, porque:
- Não há nenhum usuário cadastrado no banco de dados
- O `UsuarioRepository` ainda não está conectado ao Prisma real (retorna `null` por padrão)

Para testar com sucesso, você precisa seguir os passos abaixo.

---

### 2. Pré-requisitos

Tenha instalado:
- [Node.js](https://nodejs.org) (versão LTS)
- [Docker Desktop](https://www.docker.com/products/docker-desktop)
- [Postman](https://www.postman.com) (ou qualquer cliente HTTP)

---

### 3. Subir o banco de dados com Docker

Na raiz do projeto (`C:\Users\gutit\DashPulse`):

```bash
docker compose up -d
docker compose ps
```

Confirme que o container do PostgreSQL está rodando.

---

### 4. Instalar dependências e gerar contrato do Prisma

```bash
cd backend
npm install
npx prisma contract emit
```

> O `npx prisma contract emit` é necessário **apenas uma vez** (ou quando alterar o `schema.prisma`). Não é preciso rodar toda vez que for testar.

---

### 5. Rodar as migrações

```bash
npx prisma migrate dev --name init
```

Isso cria as tabelas no banco, incluindo a tabela `Usuario`.

---

### 6. Criar um usuário de teste no banco

Abra o Prisma Studio:

```bash
npx prisma studio
```

No navegador, acesse a tabela `Usuario` e crie um registro com:

| Campo | Valor |
|---|---|
| `email` | `admin@dashpulse.com` |
| `senhaHash` | Um hash bcrypt válido (veja abaixo) |
| `perfil` | `ADMIN` |
| `ativo` | `true` |

#### Como gerar o hash bcrypt da senha

Você pode gerar o hash localmente com um script rápido:

```ts
import { hash } from "bcrypt";

const senhaHash = await hash("123456", 10);
console.log(senhaHash);
```

Ou use um gerador online de hash bcrypt. Cole o resultado no campo `senhaHash` do usuário no Prisma Studio.

---

### 7. Configurar variáveis de ambiente

Verifique se o arquivo `backend/.env` existe com:

```env
DATABASE_URL="postgresql://gestao:gestao_dev@localhost:5432/gestao"
JWT_SECRET="sua_chave_secreta_aqui"
```

Se não existir, crie com base no `backend/.env.example`.

---

### 8. Iniciar a API

```bash
npm run start:dev
```

Você deve ver: `API rodando em http://localhost:3333`

---

### 9. Testar o login no Postman

**Método:** `POST`  
**URL:** `http://localhost:3333/api/auth/login`  
**Headers:** `Content-Type: application/json`  
**Body (raw → JSON):**

```json
{
  "email": "admin@dashpulse.com",
  "senha": "123456"
}
```

---

### 10. Possíveis respostas

| Status | Corpo da resposta | Significado |
|---|---|---|
| `200 OK` | `{ "ok": true, "data": { "accessToken": "...", "usuario": { "id": 1, "email": "...", "perfil": "ADMIN" } } }` | Login bem-sucedido |
| `400 Bad Request` | `{ "ok": false, "error": "Dados de entrada inválidos" }` | Email ou senha não passaram na validação Zod |
| `401 Unauthorized` | `{ "ok": false, "error": "E-mail ou senha inválidos" }` | Usuário não encontrado ou senha incorreta |
| `401 Unauthorized` | `{ "ok": false, "error": "Usuário inativo..." }` | Usuário existe mas está inativo |
| `500 Internal Server Error` | `{ "ok": false, "error": "Erro interno do servidor" }` | Erro inesperado |

---

### 11. Resumo do que é necessário para testar com sucesso

1. ✅ Banco de dados rodando (Docker)
2. ✅ Migrações aplicadas (`prisma migrate dev`)
3. ✅ Usuário cadastrado no banco com senha em hash bcrypt
4. ✅ `.env` configurado com `DATABASE_URL` e `JWT_SECRET`
5. ✅ Servidor iniciado (`npm run start:dev`)
6. ✅ Requisição POST com body JSON válido no Postman

---

## Próximos Passos (Passo 2)

- CRUD de Cargos e Colaboradores
- Registro na tabela `LogAuditoria`

---

*Este documento faz parte da série de passos para implementação do DashPulse. Cada passo pode ser desenvolvido em branch separada seguindo as regras de versionamento do projeto.*