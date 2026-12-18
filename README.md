# DashPulse

Sistema web de gestão de **RH e financeiro** para empresas. Reúne colaboradores, cargos, ponto, férias, exames, pagamentos, vales, contas a pagar e calendário, com acesso por perfil de usuário.

> **Status:** em desenvolvimento. O login, a proteção de rotas por token e perfil, a gestão de usuários e senhas e o cadastro de cargos e colaboradores (API e telas) já funcionam. Os demais módulos estão planejados.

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
| Front-end | React 19, Vite, Tailwind CSS 4, React Router; testes com Vitest |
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
                                      → compara a senha (bcrypt) → gera o token de acesso (JWT)
                                      e o refresh token (cookie)
```

Nas rotas protegidas, o middleware `autenticar` confere o token e o `autorizar` confere o perfil. Veja [docs/READMEmiddleware.md](docs/READMEmiddleware.md).

**Perfis de acesso**

| Perfil | Acesso |
|---|---|
| Admin | Acesso completo: configuração, usuários, permissões e relatórios |
| Financeiro | Pagamentos, vales e contas a pagar |
| RH | Cadastro, exames, férias, faltas e pontos |
| Gestor | Consultas e aprovações de colaboradores |
| Funcionário | Apenas os próprios dados |

**Telas**

Todos têm **Trocar senha**. Sem login, há **Esqueci a senha** e a tela de criar a senha, aberta pelo link do e-mail. Só o Admin vê **Usuários**: cria por convite, muda o perfil, liga ao colaborador, desativa e consulta o histórico de acessos.

Quem tem o perfil Admin, RH, Financeiro ou Gestor vê no menu:

| Tela | O que faz | Admin e RH também |
|---|---|---|
| Colaboradores | Lista com busca por nome, filtro por situação e paginação | Criam, editam, desativam e reativam |
| Cargos | Lista dos cargos | Criam, editam e excluem |

O perfil Funcionário vê apenas a página inicial e a troca de senha. O menu só organiza a tela: quem barra o acesso é a API. As telas seguem o tema do sistema operacional, ou o escolhido no menu (Claro, Escuro ou Automático), que fica guardado no navegador.

**Módulos planejados:** férias e afastamentos, exames e ASO, ponto e banco de horas, faltas e atestados, pagamentos, vales e benefícios, contas a pagar, comprovantes, calendário e relatórios.

**Estrutura do módulo de autenticação** (`backend/src/modules/auth/`)

| Pasta | Função |
|---|---|
| `routes/` | Define as rotas e monta as dependências |
| `middlewares/` | `autenticar` (token) e `autorizar` (perfil) |
| `interfaces/` | Contratos usados entre as camadas |
| `controllers/` | Recebe a requisição HTTP e devolve a resposta |
| `services/` | Regras do login e da sessão (valida, compara senha, gera e renova os tokens) |
| `repositories/` | Consulta o usuário e as sessões no banco |
| `providers/` | bcrypt (hash), JWT (token de acesso) e refresh token |
| `dto/` | Schemas de entrada e saída (Zod) |

Usuários e senhas ficam em `modules/auth/` e `modules/usuario/`; detalhes em [docs/READMEusuario.md](docs/READMEusuario.md).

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

Abra http://localhost:5173 e entre com `admin@empresa.com` / `123456`. A API precisa estar no ar: o servidor do Vite repassa para ela tudo que começa com `/api`.

Em produção não há seed: crie o primeiro administrador com `npm run admin:criar -- pessoa@empresa.com`, que imprime o link para criar a senha.

Sem SMTP configurado, os e-mails de convite e de redefinição aparecem no terminal da API.

### Dia a dia

```bash
docker compose up -d
cd backend && npm run start:dev
# em outro terminal
cd frontend && npm run dev
```

### Variáveis de ambiente (`backend/.env`)

```env
DATABASE_URL="postgresql://gestao:gestao_dev@localhost:5432/gestao"
JWT_SECRET="cole_aqui_a_chave_gerada"   # mínimo de 32 caracteres
PORT=3333                               # opcional
HOST=127.0.0.1                          # opcional; 0.0.0.0 atende a rede
TRUST_PROXY=0                           # opcional; quantos proxies há na frente da API
APP_URL=http://localhost:5173           # endereço do site, usado nos links de senha
# E-mail: sem SMTP_HOST, fora de produção, sai no terminal
SMTP_HOST=smtp.exemplo.com
SMTP_PORT=587
SMTP_USER=usuario@exemplo.com
SMTP_PASS=senha_do_smtp
EMAIL_REMETENTE=DashPulse <nao-responda@exemplo.com>
```

A API valida essas variáveis ao iniciar e não sobe se alguma estiver errada. Em produção (`NODE_ENV=production`), o `SMTP_HOST` é obrigatório e o `APP_URL` precisa ser `https`. Para gerar o `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Os valores de usuário, senha e banco devem ser os mesmos do `docker-compose.yml`. Em produção, use senhas e chaves fortes guardadas fora do código.

### Scripts do back-end

| Script | O que faz |
|---|---|
| `npm run start:dev` | Inicia a API carregando o `.env` |
| `npm run start:watch` | Inicia a API e reinicia a cada alteração nos arquivos |
| `npm run build:dist` | Compila o TypeScript para `dist/` |
| `npm run start:dist` | Compila e inicia a versão compilada |
| `npm run prisma:generate` | Gera o contrato do Prisma 8 |
| `npm run prisma:migrate` | Aplica a migração no banco |
| `npm run prisma:seed` | Cria ou atualiza o usuário admin (só em banco local) |
| `npm run admin:criar -- email` | Cria o primeiro admin ou recupera o acesso dele |
| `npm test` | Roda todos os testes |
| `npm run test:unit` | Só os testes de regras, sem banco |
| `npm run test:api` | Só os testes de rotas, no banco de teste |

### Scripts do front-end

| Script | O que faz |
|---|---|
| `npm run dev` | Inicia o site em http://localhost:5173 |
| `npm run build` | Confere os tipos e gera a versão final em `dist/` |
| `npm run lint` | Confere o código com o ESLint |
| `npm test` | Roda os testes (Vitest) |

### Testes

Os testes do back-end usam o `node:test`, do próprio Node.

```bash
docker compose up -d               # os testes de rota precisam do banco
cd backend
cp .env.test.example .env.test     # só na primeira vez; no Windows (cmd): copy .env.test.example .env.test
npm test
```

| Pasta | O que testa | Precisa de banco |
|---|---|---|
| `test/unit/` | Regras, validações, middlewares, token e tratamento de erros | Não |
| `test/api/` | Rotas de autenticação, senhas, usuários, cargos e colaboradores, com a API no ar | Sim |

Os testes de rota **apagam todas as tabelas**, por isso usam um banco separado, o `gestao_teste`, criado e migrado automaticamente. Eles se recusam a rodar se a `DATABASE_URL` do `.env.test` não for de um banco local com nome terminado em `_teste`. O banco de desenvolvimento não é alterado.

Para conferir os tipos dos testes: `npx tsc -p test`.

No front-end, os testes ficam em `frontend/test/`. O `npm test` confere o cliente da API (login, renovação da sessão e logout), o menu por perfil, a validação dos formulários, o filtro da lista e a formatação de valores. Ele não precisa da API nem do banco.

No GitHub, o workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) roda a checagem de tipos e os testes do back-end, e o lint, os testes e o build do front-end, a cada pull request e a cada envio para a `main`.

## API

### `GET /saude`
Retorna `{ "ok": true }`. Serve para conferir se a API e o banco estão no ar; com o banco fora, responde 503.

### `POST /api/auth/login`

Corpo (JSON, com o cabeçalho `Content-Type: application/json`):

```json
{ "email": "admin@empresa.com", "senha": "123456" }
```

| Status | Significado |
|---|---|
| 200 | Login válido. Retorna `{ ok: true, data: { accessToken, usuario } }` e o cookie `refreshToken` |
| 400 | Corpo inválido (e-mail mal formado ou senha com menos de 6 caracteres) |
| 401 | E-mail ou senha inválidos, ou usuário inativo |
| 429 | Muitas tentativas falhas em 15 minutos (5 por IP ou 20 por conta) |
| 500 | Erro interno (por exemplo, banco indisponível) |

**Usuário de teste criado pelo seed (só para desenvolvimento):** `admin@empresa.com` / `123456`.

O `accessToken` vale **15 minutos**. Para continuar logado sem repetir a senha, use o `/api/auth/refresh`.

### `POST /api/auth/refresh`

Sem corpo e sem `Authorization`: a identificação é o cookie `refreshToken`. Cada renovação troca o cookie e dá mais 7 dias.

| Status | Significado |
|---|---|
| 200 | Retorna `{ ok: true, data: { accessToken, usuario } }` e um cookie novo |
| 401 | Sem cookie, cookie inválido, expirado ou já usado, sessão encerrada ou usuário desativado |
| 429 | Muitas tentativas falhas em 15 minutos (30 por IP; pedidos sem cookie não contam) |

O cookie é `HttpOnly`, `Secure` e `SameSite=Strict`. Por isso o front-end precisa chamar a API pela mesma origem (proxy), e o navegador não o guarda em `http://` fora do `localhost` (o Safari, nem no `localhost`). Detalhes em [docs/READMELogin.md](docs/READMELogin.md).

### `GET /api/auth/me`

Rota protegida. Envie o token do login no cabeçalho `Authorization: Bearer <accessToken>`.

| Status | Significado |
|---|---|
| 200 | Retorna `{ ok: true, data: { id, email, perfil } }` |
| 401 | Sem token, token inválido ou expirado, ou usuário desativado |

### `POST /api/auth/logout`

Rota protegida, sem corpo. Invalida os tokens de acesso e de refresh do usuário, em qualquer dispositivo, e apaga o cookie. Se o token de acesso já expirou, renove antes.

| Status | Significado |
|---|---|
| 204 | Sessões encerradas; faça login de novo |
| 401 | Sem token, token inválido ou expirado |

### Senhas e usuários

| Rota | Acesso |
|---|---|
| `POST /api/auth/esqueci-senha` e `POST /api/auth/definir-senha` | Públicas |
| `POST /api/auth/senha` | Logado |
| `/api/usuarios` | Admin |

Corpos, respostas e regras em [docs/READMEusuario.md](docs/READMEusuario.md).

### Cargos

Rotas protegidas: envie `Authorization: Bearer <accessToken>`.

| Rota | Perfis | Sucesso |
|---|---|---|
| `GET /api/cargos` e `GET /api/cargos/:id` | Admin, RH, Financeiro, Gestor (sem salário de referência) | 200 |
| `POST /api/cargos` | Admin, RH | 201 |
| `PUT /api/cargos/:id` e `DELETE /api/cargos/:id` | Admin, RH | 200 |

Erros: 400 (dados ou id inválidos), 401 (sem token válido), 403 (perfil sem permissão), 404 (cargo não encontrado) e 409 (nome repetido, cargo com colaboradores ou carga acima de 30 horas com estagiário). Campos e regras em [docs/READMEcargo.md](docs/READMEcargo.md).

### Colaboradores

Rotas protegidas: envie `Authorization: Bearer <accessToken>`.

| Rota | Perfis | Sucesso |
|---|---|---|
| `GET /api/colaboradores` e `GET /api/colaboradores/:id` | Admin, RH, Financeiro, Gestor (sem CPF, e-mail, telefone e salário) | 200 |
| `POST /api/colaboradores` | Admin, RH | 201 |
| `PUT /api/colaboradores/:id` e `PATCH /api/colaboradores/:id/status` | Admin, RH | 200 |

A listagem é paginada (`?pagina=1&porPagina=50`, no máximo 100 por página) e responde `{ itens, pagina, porPagina, total }`.

Erros: 400 (dados ou id inválidos), 401 (sem token válido), 403 (perfil sem permissão), 404 (colaborador não encontrado) e 409 (CPF repetido ou estagiário em cargo acima de 30 horas). Campos e regras em [docs/READMEcolaborador.md](docs/READMEcolaborador.md).

## Solução de problemas

**O login responde "E-mail ou senha inválidos" (401)**

1. **Confira o usuário no banco:**
   ```bash
   docker compose exec db psql -U gestao -d gestao -c "SELECT email, ativo FROM \"Usuario\";"
   ```
   Se não aparecer `admin@empresa.com`, o seed rodou em outro banco ou não rodou. O e-mail precisa estar gravado em minúsculas.
2. **Confira o corpo no Postman:** use `Body > raw > JSON` com os campos `email` e `senha` (não `password`).
3. **Confira se não há outro PostgreSQL na porta 5432.** Um Postgres instalado no Windows pode responder no lugar do container, e o seed e a API acabam falando com um banco diferente do esperado.
4. **Banco criado com outra senha:** o Docker só aplica `POSTGRES_USER` e `POSTGRES_PASSWORD` na primeira criação do volume. Para recriar do zero (apaga os dados): `docker compose down -v` e suba de novo.

**O login funciona, mas a sessão cai ao recarregar a página:** o cookie de sessão é `Secure`. Fora do `localhost` ele exige HTTPS, e o Safari não o guarda nem no `localhost`.

**A API não sobe e mostra "Variáveis de ambiente inválidas":** a mensagem diz qual variável corrigir no `backend/.env`. O `JWT_SECRET` precisa ter pelo menos 32 caracteres.

**O terminal mostra "Conexão com o banco perdida":** o banco reiniciou ou parou. A API continua no ar e reconecta sozinha quando o banco voltar.

**As pastas `.agents`, `.claude`, `.cursor` e `.devin` reaparecem:** o Prisma as recria a cada comando. Elas já estão no `.gitignore` e não devem ser enviadas ao GitHub.

## Versionamento

- Nunca faça commit do `.env` (use o `.env.example`).
- Uma branch por tarefa (`feat/login`, `fix/...`); a `main` fica sempre funcionando.
- Commits pequenos, com prefixos `chore:`, `feat:` e `fix:`.
- Use tags nas entregas (`v0.1.0` para o MVP).

## Próximos passos

1. Colocar no ar: hospedagem, backup e importação dos colaboradores.

A ordem completa está em [docs/readmeDashPulse.md](docs/readmeDashPulse.md).

## Versionamento e Contribuição 🤝

Contribuições são bem-vindas! Para manter o histórico limpo e a `main` estável, siga as regras de versionamento acima.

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
```
