# Dashboard de gerenciamento

Sistema web para gestão de **recursos humanos** e **financeiro** de uma empresa: colaboradores, cargos, ponto, banco de horas, exames, férias, pagamentos, vales, contas a pagar e calendário, com acesso por perfil.

## Tecnologias

| Camada | Tecnologias |
|---|---|
| Front-end | React, Vite, Tailwind CSS |
| Back-end | Node.js, TypeScript, Express, Zod |
| Banco de dados | PostgreSQL (ou MySQL) com Prisma ORM |
| Infraestrutura | Docker e docker compose; Vercel para hospedar o front-end |

## Arquitetura

```
Usuário → Front-end → API REST → Autenticação e permissões
                              → Módulo RH
                              → Financeiro
                              → Ponto
                              → Planejamento
                              → Banco de dados
                              → Armazenamento de documentos
```

## Perfis de acesso

| Perfil | Acesso |
|---|---|
| Adm | Acesso completo: configuração, usuários, permissões e relatórios |
| Financeiro | Pagamentos, vales e contas a pagar |
| RH | Cadastro, exames, férias, faltas e pontos de cada funcionário |
| Gestor | Consultas e aprovações de colaboradores e funcionários |
| Funcionário | Apenas os próprios dados: perfil, ponto, férias, pagamentos, benefícios e solicitações |

> A etapa de cada requisito abaixo é uma sugestão e deve ser validada com a empresa.
> **MVP** = entra primeiro. **Fase 2** = depois do MVP. **2ª etapa** = integração e automação (possível SaaS).

## Requisitos funcionais

| ID | Módulo | Requisito | Etapa |
|---|---|---|---|
| RF01 | Acesso | Login com e-mail e senha | MVP |
| RF02 | Acesso | Controle de sessão (login, expiração, logout) | MVP |
| RF03 | Acesso | Cinco perfis (Adm, Financeiro, RH, Gestor, Funcionário), cada um com seus acessos | MVP |
| RF04 | Acesso | O Adm gerencia usuários e permissões | MVP |
| RF05 | Acesso | Registro de quem criou, editou ou excluiu informações | MVP |
| RF06 | Acesso | Histórico de acessos | Fase 2 |
| RF07 | Dashboard | Dashboard inicial próprio de cada perfil, com cards de indicadores | MVP |
| RF08 | Dashboard | O clique em um indicador leva à página do módulo responsável | MVP |
| RF09 | Dashboard | Gráficos de despesas e pagamentos | Fase 2 |
| RF10 | Dashboard | Notificações de pendências e vencimentos | Fase 2 |
| RF11 | Dashboard | Últimas alterações e demandas próximas | Fase 2 |
| RF12 | Colaboradores | Cadastro (dados pessoais, contrato, status, data de admissão) | MVP |
| RF13 | Colaboradores | Pesquisar por nome, editar, ativar e desativar | MVP |
| RF14 | Colaboradores | Anexar documentos e contrato | MVP |
| RF15 | Cargos | Cadastro com descrição, salário de referência e carga horária | MVP |
| RF16 | Cargos | Histórico de alterações | Fase 2 |
| RF17 | Férias | Registrar férias e afastamentos, exibidos no calendário | Fase 2 |
| RF18 | Exames e ASO | Registrar exames com data de realização e vencimento | Fase 2 |
| RF19 | Exames e ASO | Status (vencido, pendente, realizado) e histórico | Fase 2 |
| RF20 | Exames e ASO | Notificar vencimentos próximos | Fase 2 |
| RF21 | Ponto | Registrar entrada, saída e intervalos (controle manual) | MVP |
| RF22 | Ponto | Consultar marcações por funcionário (admin) | MVP |
| RF23 | Ponto | Corrigir marcação mediante autorização | Fase 2 |
| RF24 | Ponto | Consultar o espelho de ponto | MVP |
| RF25 | Ponto | Integração com relógio físico, importação de arquivos e registro por aplicativo (inclusive home office) | 2ª etapa |
| RF26 | Banco de horas | Registrar horas positivas e negativas e fazer ajustes manuais | Fase 2 |
| RF27 | Banco de horas | Registrar compensações e gerar relatórios por período | Fase 2 |
| RF28 | Faltas | Lançar faltas e atestados, com anexo do comprovante | Fase 2 |
| RF29 | Horas | Planilha de horas mensal por colaborador, exportável em .xlsx | Fase 2 |
| RF30 | Pagamentos | Calcular valor previsto (horas trabalhadas, faltas, atrasos, extras e descontos) | Fase 2 |
| RF31 | Pagamentos | Versão inicial manual, informando início e fim do mês | Fase 2 |
| RF32 | Pagamentos | Cálculo automático a partir do banco de horas e do contrato | 2ª etapa |
| RF33 | Vales e benefícios | Cadastro de tipos, com valor diário ou mensal | Fase 2 |
| RF34 | Vales e benefícios | Cálculo diferente por benefício (ex.: transporte = 5,50 × 21 dias) | Fase 2 |
| RF35 | Vales e benefícios | Controle de pagamentos, histórico de concessões e relatório por funcionário | Fase 2 |
| RF36 | Contas a pagar | Cadastro com descrição, valores, vencimento, status e forma de pagamento | Fase 2 |
| RF37 | Contas a pagar | Alerta na tela inicial para despesas perto do vencimento | Fase 2 |
| RF38 | Comprovantes | Anexar comprovantes às despesas e aos pagamentos | Fase 2 |
| RF39 | Calendário | Exibir férias, exames, pagamentos, contas e reuniões, nas visões mensal, semanal e diária | Fase 2 |
| RF40 | Calendário | Criar, editar, excluir e filtrar eventos, com lembretes e registro de quem criou | Fase 2 |
| RF41 | Relatórios | Relatórios gerais (Adm) | Fase 2 |
| RF42 | Funcionário | Consultar apenas os próprios dados | Fase 2 |
| RF43 | Funcionário | Fazer solicitações e ver notificações | Fase 2 |
| RF44 | Geral | Configurações do sistema e opções de acessibilidade | Fase 2 |

## Como começar

### Pré-requisitos

- [Node.js](https://nodejs.org) (versão LTS)
- [Docker Desktop](https://www.docker.com/products/docker-desktop)
- [Git](https://git-scm.com)

### Estrutura de pastas

```
gestao/
├── backend/
├── frontend/
├── docker-compose.yml
├── .gitignore
└── README.md
```

### 1. Banco de dados com Docker

Crie o `docker-compose.yml` na raiz do projeto:

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_USER: gestao
      POSTGRES_PASSWORD: gestao_dev
      POSTGRES_DB: gestao
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql/data]
volumes:
  pgdata:
```

Comandos:

```bash
docker compose up -d      # liga o banco em segundo plano
docker compose ps         # mostra se está rodando
docker compose down       # desliga (os dados continuam salvos)
```

> A senha `gestao_dev` é só para desenvolvimento. Em produção, use uma senha forte guardada fora do código.

### 2. API (back-end)

```bash
mkdir backend && cd backend
npm init -y
npm i express zod @prisma/client
npm i -D typescript tsx prisma @types/node @types/express
npx tsc --init
npx prisma init
```

Crie `backend/src/server.ts`:

```ts
import express from "express";

const app = express();
app.use(express.json());

app.get("/saude", (_req, res) => res.json({ ok: true }));

app.listen(3333, () => console.log("API em http://localhost:3333"));
```

Rode a API:

```bash
npx tsx watch src/server.ts
```

Abra `http://localhost:3333/saude`. Se aparecer `{"ok":true}`, a base está funcionando.

### 3. Variáveis de ambiente

O `prisma init` cria o arquivo `backend/.env`. Confira a URL do banco:

```
DATABASE_URL="postgresql://gestao:gestao_dev@localhost:5432/gestao"
```

Crie também um `backend/.env.example` com valores falsos, que esse sim vai para o Git:

```
DATABASE_URL="postgresql://usuario:senha@localhost:5432/nome_do_banco"
```

### 4. Schema do banco (Prisma)

No `backend/prisma/schema.prisma`, mantenha os blocos `generator` e `datasource` gerados pelo Prisma (eles mudam conforme a versão) e acrescente os modelos:

```prisma
enum Perfil {
  ADMIN
  FINANCEIRO
  RH
  GESTOR
  FUNCIONARIO
}

model Usuario {
  id          Int          @id @default(autoincrement())
  email       String       @unique
  senhaHash   String
  perfil      Perfil
  ativo       Boolean      @default(true)
  criadoEm    DateTime     @default(now())
  colaborador Colaborador?
}

model Cargo {
  id                  Int           @id @default(autoincrement())
  nome                String        @unique
  descricao           String?
  salarioReferencia   Decimal       @db.Decimal(10, 2)
  cargaHorariaSemanal Int
  colaboradores       Colaborador[]
}

model Colaborador {
  id           Int      @id @default(autoincrement())
  nome         String
  cpf          String   @unique
  email        String?
  telefone     String?
  dataAdmissao DateTime
  ativo        Boolean  @default(true)
  cargoId      Int
  cargo        Cargo    @relation(fields: [cargoId], references: [id])
  usuarioId    Int?     @unique
  usuario      Usuario? @relation(fields: [usuarioId], references: [id])
}

model LogAuditoria {
  id         Int      @id @default(autoincrement())
  usuarioId  Int
  acao       String
  entidade   String
  entidadeId Int?
  criadoEm   DateTime @default(now())
}
```

Crie as tabelas:

```bash
npx prisma migrate dev --name init
```

### 5. Front-end

Na raiz do projeto:

```bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm run dev
```

Depois instale o Tailwind CSS seguindo o guia oficial para Vite (o passo a passo muda com frequência): <https://tailwindcss.com/docs/installation>.

Para fechar a primeira etapa, faça uma página que chame `http://localhost:3333/saude` e mostre "API conectada".

## Versionamento (Git)

Crie o `.gitignore` na raiz **antes** do primeiro commit:

```
node_modules/
.env
dist/
uploads/
```

Inicie o repositório:

```bash
cd gestao
git init -b main
git add .
git commit -m "chore: estrutura inicial do projeto"
```

Sequência dos primeiros commits, usando uma branch por tarefa:

```bash
git switch -c feat/ambiente
git add .
git commit -m "chore: docker compose e api com rota de saude"
git commit -am "feat: schema inicial com usuario, cargo e colaborador"
git switch main
git merge feat/ambiente
git tag v0.0.1
```

Backup no GitHub (crie antes um repositório **privado** no site):

```bash
git remote add origin <url-do-repositorio>
git push -u origin main --tags
```

Nas próximas vezes, basta `git push`.

### Regras de versionamento

- Nunca faça commit do `.env`.
- Uma branch por tarefa (`feat/login`, `feat/colaboradores`, `fix/calculo-horas`). A `main` fica sempre funcionando.
- Commits pequenos, com prefixos: `chore:` (configuração), `feat:` (funcionalidade), `fix:` (correção).
- Use tags nas entregas (`v0.1.0` para o MVP).

## Próximos passos

1. Login: criar o usuário Admin com senha em hash, validar com Zod, devolver um token (JWT) e criar o middleware de perfil.
2. CRUD de Cargos e Colaboradores, com registro na tabela `LogAuditoria`.
3. Front-end: layout com menu lateral por perfil, login e tela de colaboradores.
