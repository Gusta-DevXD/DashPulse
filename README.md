# DashPulse

Sistema web de gestão de **RH e financeiro** para empresas. Reúne colaboradores, cargos, ponto, férias, exames, pagamentos, vales, contas a pagar e calendário, com acesso por perfil de usuário.

> **Status:** em desenvolvimento. O login já funciona (e-mail e senha, token JWT). Os demais módulos estão planejados.

## Sumário
- [Tecnologias](#tecnologias)
- [Como o sistema funciona](#como-o-sistema-funciona)
- [Como usar](#como-usar)
- [API](#api)
- [Solução de problemas](#solução-de-problemas)
- [Versionamento e Contribuição](#versionamento-e-contribuição)
- [Próximos passos](#próximos-passos)
- [Licença](#license)

## Tecnologias

| Camada | Tecnologias |
|---|---|
| Front-end | React 19, Vite, Tailwind CSS (interface em construção) |
| Back-end | Node.js, TypeScript, Express 5, Zod |
| Autenticação | bcrypt (hash de senha), jsonwebtoken (JWT) |
| Banco de dados | PostgreSQL 16 |
| Acesso ao banco | `pg` (node-postgres) nas consultas; Prisma 8 (RC) para o contrato e as migrações |
| Infraestrutura | Docker e docker compose |

## Como o sistema funciona

```
Usuário → Front-end (React) → API REST (Express) → PostgreSQL
                                   │
                                   └─ módulo auth: validação (Zod) → busca o usuário
                                      → compara a senha (bcrypt) → gera o token (JWT)
```

**Perfis de acesso**

| Perfil | Acesso |
|---|---|
| Admin | Acesso completo: configuração, usuários, permissões e relatórios |
| Financeiro | Pagamentos, vales e contas a pagar |
| RH | Cadastro, exames, férias, faltas e pontos |
| Gestor | Consultas e aprovações de colaboradores |
| Funcionário | Apenas os próprios dados |

**Módulos planejados:** colaboradores, cargos, férias e afastamentos, exames e ASO, ponto e banco de horas, faltas e atestados, pagamentos, vales e benefícios, contas a pagar, comprovantes, calendário e relatórios.

**Estrutura do módulo de login** (`backend/src/modules/auth/`)

| Pasta | Função |
|---|---|
| `routes/` | Define a rota e monta as dependências |
| `controllers/` | Recebe a requisição HTTP e devolve a resposta |
| `services/` | Regra do login (valida, busca, compara senha, gera token) |
| `repositories/` | Consulta o usuário no banco |
| `providers/` | bcrypt (hash) e JWT (token) |
| `dto/` | Schemas de entrada e saída (Zod) |

## Como usar

### Pré-requisitos

Node.js (LTS), 
Docker Desktop, 
Git.

### Primeira execução

```bash
#Clone do repositorio
git clone <url-do-repositorio>
cd DashPulse
```

```bash
# 1. Banco de dados
docker compose up -d

# 2. Back-end
cd backend
npm install
cp .env.example .env        # no Windows (cmd): copy .env.example .env
npm run prisma:generate     # gera o contrato do Prisma
npm run prisma:migrate      # cria as tabelas
npm run prisma:seed         # cria o usuário admin de teste
npm run start:dev           # API em http://localhost:3333
```

```bash
# 3. Front-end (em outro terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

### Dia a dia

```bash
docker compose up -d
cd backend && npm run start:dev
```

### Variáveis de ambiente (`backend/.env`)

```env
DATABASE_URL="postgresql://gestao:gestao_dev@localhost:5432/gestao"
JWT_SECRET="troque_por_uma_chave_forte"
```

Os valores de usuário, senha e banco devem ser os mesmos do `docker-compose.yml`. Em produção, use senhas e chaves fortes guardadas fora do código.

### Scripts do back-end

| Script | O que faz |
|---|---|
| `npm run start:dev` | Inicia a API carregando o `.env` |
| `npm run start:watch` | Inicia em modo watch (**não carrega o `.env`**, veja abaixo) |
| `npm run build:dist` | Compila o TypeScript para `dist/` |
| `npm run start:dist` | Compila e inicia a versão compilada |
| `npm run prisma:generate` | Gera o contrato do Prisma 8 |
| `npm run prisma:migrate` | Aplica a migração no banco |
| `npm run prisma:seed` | Cria ou atualiza o usuário admin |

## API

### `GET /saude`
Retorna `{ "ok": true }`. Serve para conferir se a API está no ar.

### `POST /api/auth/login`

Corpo (JSON, com o cabeçalho `Content-Type: application/json`):

```json
{ "email": "admin@empresa.com", "senha": "123456" }
```

| Status | Significado |
|---|---|
| 200 | Login válido. Retorna `{ ok: true, data: { accessToken, usuario } }` |
| 400 | Corpo inválido (e-mail mal formado ou senha com menos de 6 caracteres) |
| 401 | E-mail ou senha inválidos, ou usuário inativo |
| 500 | Erro interno (por exemplo, banco indisponível) |

**Usuário de teste criado pelo seed (só para desenvolvimento):** `admin@empresa.com` / `123456`.

## Solução de problemas

**O login responde "E-mail ou senha inválidos" (401)**

1. **Confira o usuário no banco:**
   ```bash
   docker compose exec db psql -U gestao -d gestao -c "SELECT email, ativo FROM \"Usuario\";"
   ```
   Se não aparecer `admin@empresa.com`, o seed rodou em outro banco ou não rodou. A comparação do e-mail diferencia maiúsculas de minúsculas.
2. **Confira o corpo no Postman:** use `Body > raw > JSON` com os campos `email` e `senha` (não `password`).
3. **Confira se não há outro PostgreSQL na porta 5432.** Um Postgres instalado no Windows pode responder no lugar do container, e o seed e a API acabam falando com um banco diferente do esperado.
4. **Banco criado com outra senha:** o Docker só aplica `POSTGRES_USER` e `POSTGRES_PASSWORD` na primeira criação do volume. Para recriar do zero (apaga os dados): `docker compose down -v` e suba de novo.
5. **`start:watch` não lê o `.env`**, então `DATABASE_URL` e `JWT_SECRET` ficam vazios. Use `npm run start:dev`.

**As pastas `.agents`, `.claude`, `.cursor` e `.devin` reaparecem:** o Prisma as recria a cada comando. Elas já estão no `.gitignore` e não devem ser enviadas ao GitHub.

## Versionamento

- Nunca faça commit do `.env` (use o `.env.example`).
- Uma branch por tarefa (`feat/login`, `fix/...`); a `main` fica sempre funcionando.
- Commits pequenos, com prefixos `chore:`, `feat:` e `fix:`.
- Use tags nas entregas (`v0.1.0` para o MVP).

## Próximos passos

1. Middleware de permissão por perfil.
2. CRUD de cargos e colaboradores, com registro de auditoria.
3. Front-end: login, menu lateral por perfil e tela de colaboradores.

## Versionamento e Contribuição 🤝

Contribuições são bem-vindas! Para manter o histórico limpo e a main estável

---

### `LICENSE` 

```text
MIT License

Copyright (c) 2026 DashPulse

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.