# DashPulse - Gestão RH e Financeira

Sistema web completo para gestão de recursos humanos e financeiro de empresas, com controle de colaboradores, cargos, ponto, férias, pagamentos, vales, contas a pagar e calendário, com acesso por perfil de usuário.

## ✨ Tecnologias

| Camada | Tecnologias |
|---|---|
| **Front-end** | React 19, Vite, Tailwind CSS |
| **Back-end** | Node.js, TypeScript, Express, Zod, Prisma 8 ORM (RC), pg (node-postgres) |
| **Banco de dados** | PostgreSQL com Prisma 8 (contracts + migrações TypeScript) |
| **Autenticação** | bcrypt (hash), jsonwebtoken (JWT) |
| **Infraestrutura** | Docker e docker-compose; em produção a API entrega também o front-end |

---

## 🏗️ Arquitetura

```
Usuário → Front-end → API REST → Autenticação e permissões
          → Módulo RH          → Financeiro
          → Ponto              → Planejamento
          → Banco de dados     → Armazenamento de documentos
```

---

## 👥 Perfis de Acesso

| Perfil | Acesso |
|---|---|
| **Adm** | Acesso completo: configuração, usuários, permissões e relatórios |
| **Financeiro** | Pagamentos, vales e contas a pagar |
| **RH** | Cadastro, exames, férias, faltas e pontos de cada funcionário |
| **Gestor** | Consultas e aprovações de colaboradores e funcionários |
| **Funcionário** | Apenas os próprios dados: perfil, ponto, férias, pagamentos, benefícios e solicitações |

---

## 📋 Requisitos Funcionais

| ID | Módulo | Requisito | Etapa |
|---|---|---|---|
| RF01 | Acesso | Login com e-mail e senha | MVP |
| RF02 | Acesso | Controle de sessão (login, expiração, logout) | MVP |
| RF03 | Acesso | Cinco perfis (Adm, Financeiro, RH, Gestor, Funcionário) | MVP |
| RF04 | Acesso | O Adm gerencia usuários e permissões | MVP |
| RF05 | Acesso | Registro de quem criou, editou ou excluiu informações | MVP |
| RF06 | Acesso | Histórico de acessos | MVP |
| RF07 | Dashboard | Dashboard inicial próprio de cada perfil, com cards de indicadores | Fase 2 |
| RF08 | Dashboard | Clique em indicador leva à página do módulo responsável | Fase 2 |
| RF09 | Dashboard | Gráficos de despesas e pagamentos | Fase 2 (sem dados: a folha e as contas a pagar estão fora do plano) |
| RF10 | Dashboard | Notificações de pendências e vencimentos | Fase 2 (na tela inicial; falta o e-mail) |
| RF11 | Dashboard | Últimas alterações e demandas próximas | Fase 2 (próximos 7 dias na tela inicial; faltam as últimas alterações) |
| RF12 | Colaboradores | Cadastro (dados pessoais, contrato, status, data de admissão) | MVP |
| RF13 | Colaboradores | Pesquisar por nome, editar, ativar e desativar | MVP |
| RF14 | Colaboradores | Anexar documentos e contrato | Fase 2 |
| RF15 | Cargos | Cadastro com descrição, salário de referência e carga horária | MVP |
| RF16 | Cargos | Histórico de alterações | Fase 2 |
| RF17 | Férias | Registrar férias e afastamentos, exibidos no calendário | Fase 2 |
| RF18 | Exames e ASO | Registrar exames com data de realização e vencimento | Fase 2 |
| RF19 | Exames e ASO | Status (vencido, pendente, realizado) e histórico | Fase 2 |
| RF20 | Exames e ASO | Notificar vencimentos próximos | Fase 2 |
| RF21 | Ponto | Registrar entrada, saída e intervalos (controle manual) | Ideia futura (teste) |
| RF22 | Ponto | Consultar marcações por funcionário (admin) | Fase 2 |
| RF23 | Ponto | Corrigir marcação mediante autorização | Fase 2 |
| RF24 | Ponto | Consultar o espelho de ponto | Fase 2 |
| RF25 | Ponto | Integração com relógio físico, importação de arquivos e registro por aplicativo (inclusive home office) | Fase 2 (só importar o arquivo); o resto na 2ª etapa |
| RF26 | Banco de horas | Registrar horas positivas e negativas e fazer ajustes manuais | Fase 2 |
| RF27 | Banco de horas | Registrar compensações e gerar relatórios por período | Fase 2 |
| RF28 | Faltas | Lançar faltas e atestados, com anexo do comprovante | Fase 2 |
| RF29 | Horas | Planilha de horas mensal por colaborador, exportável em .xlsx | Fase 2 |
| RF30 | Pagamentos | Calcular valor previsto (horas trabalhadas, faltas, atrasos, extras e descontos) | Não fazer |
| RF31 | Pagamentos | Versão inicial manual, informando início e fim do mês | Não fazer |
| RF32 | Pagamentos | Cálculo automático a partir do banco de horas e do contrato | Não fazer |
| RF33 | Vales e benefícios | Cadastro de tipos, com valor diário ou mensal | Fase 2 |
| RF34 | Vales e benefícios | Cálculo diferente por benefício (ex.: transporte = 5,50 × 21 dias) | Fase 2 |
| RF35 | Vales e benefícios | Controle de pagamentos, histórico de concessões e relatório por funcionário | Fase 2 |
| RF36 | Contas a pagar | Cadastro com descrição, valores, vencimento, status e forma de pagamento | Cortado\* |
| RF37 | Contas a pagar | Alerta na tela inicial para despesas perto do vencimento | Cortado\* |
| RF38 | Comprovantes | Anexar comprovantes às despesas e aos pagamentos | Cortado\* |
| RF39 | Calendário | Exibir férias, exames, pagamentos, contas e reuniões, nas visões mensal, semanal e diária | Fase 2 (visão mensal na tela inicial; faltam semanal, diária, pagamentos e contas) |
| RF40 | Calendário | Criar, editar, excluir e filtrar eventos, com lembretes e registro de quem criou | Fase 2 (reuniões com convidados, sem lembretes) |
| RF41 | Relatórios | Relatórios gerais (Adm) | Sob demanda |
| RF42 | Funcionário | Consultar apenas os próprios dados | Fase 2 |
| RF43 | Funcionário | Fazer solicitações e ver notificações | Fase 2 |
| RF44 | Geral | Configurações do sistema e opções de acessibilidade | MVP (acessibilidade); configurações na Fase 2 |
| RF45 | Acesso | Código por e-mail no login: obrigatório para Adm, RH e Financeiro, opcional para os outros, com "lembrar deste aparelho" | Antes de dados reais |

**Fora do plano**
- RF21: o lançamento manual de marcações existe, mas o ponto oficial continua sendo o do relógio da empresa.
- RF30 a RF32: a folha de pagamento fica com a contabilidade; o sistema exporta as horas (RF29).
- RF36 a RF38*: contas a pagar é outro produto. Volta se a empresa não tiver sistema financeiro.

---

## 🚀 Como Começar

### Pré-requisitos

- [Node.js](https://nodejs.org) (versão LTS)
- [Docker Desktop](https://www.docker.com/products/docker-desktop)
- [Git](https://git-scm.com)

### 1. Banco de dados com Docker

```bash
# Iniciar o banco em segundo plano
docker compose up -d

# Verificar se está rodando
docker compose ps

# Desligar (os dados continuam salvos)
docker compose down
```

### 2. API (Back-end)

```bash
cd backend

# Instalar dependências
npm install

# Configurar variáveis de ambiente (primeira vez)
copy .env.example .env

# Gerar contrato Prisma 8 (apenas na primeira vez ou ao alterar schema.prisma)
npm run prisma:generate

# Rodar migrações (aplica schema no banco)
npm run prisma:migrate

# Criar usuário admin de teste (seed)
npm run prisma:seed

# Iniciar o servidor em modo desenvolvimento
npm run start:dev
```

A API será executada em `http://localhost:3333`

### 3. Variáveis de Ambiente

Certifique-se de ter o arquivo `backend/.env` configurado (baseado no `backend/.env.example`):

```env
DATABASE_URL="postgresql://usuario:senha@localhost:5432/nome_do_banco"
JWT_SECRET="sua_chave_secreta_aqui"
PORT=3333   # opcional
```

O `JWT_SECRET` precisa ter pelo menos 32 caracteres, senão a API não sobe. Para gerar:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

> A senha e o banco acima são apenas exemplos. Em desenvolvimento local, use os valores do seu `docker-compose.yml`. Em produção, use variáveis seguras fora do código.

### Scripts disponíveis no backend

| Script | Comando | Descrição |
|---|---|---|
| `npm run start:dev` | `tsx --env-file=.env src/server.ts` | Inicia API em modo dev |
| `npm run start:watch` | `tsx watch --env-file=.env src/server.ts` | Inicia com watch automático |
| `npm run build:dist` | `tsc` | Compila TypeScript para `dist/` |
| `npm run start:dist` | `npm run build:dist && node --env-file=.env dist/server.js` | Build + inicia versão compilada |
| `npm run prisma:generate` | `prisma contract emit` | Gera contract Prisma 8 (`schema.json`, `schema.d.ts`) |
| `npx prisma migration plan --name <nome>` | | Cria uma migração a partir das mudanças no `schema.prisma` |
| `npm run prisma:migrate` | `prisma db migrate` | Aplica migrações no banco |
| `npm run prisma:seed` | `tsx --env-file=.env prisma/seed.ts` | Cria/atualiza usuário admin no banco |

### 4. Front-end

O front-end tem a tela de login e a página inicial. Com a API no ar, o Vite repassa para ela tudo que começa com `/api`.

```bash
cd frontend
npm install
npm run dev
```

O front-end será executado em `http://localhost:5173`

### 5. Primeira Execução

1. Inicie o Docker: `docker compose up -d`
2. Configure o backend (primeira vez):
   ```bash
   cd backend
   npm install
   copy .env.example .env
   npm run prisma:generate
   npm run prisma:migrate
   npm run prisma:seed
   ```
3. Inicie a API: `npm run start:dev`
4. Em outro terminal, inicie o front-end: `npm run dev`
5. Entre em http://localhost:5173 com o usuário do seed. Os testes do login pela API estão em [READMELogin.md](READMELogin.md)

### Execuções posteriores (dia a dia)

```bash
# Terminal 1 - Banco + API
docker compose up -d
cd backend && npm run start:dev

# Terminal 2 - Front-end
cd frontend && npm run dev
```

---

## 📁 Estrutura de Pastas

```
DashPulse/
├── backend/      # API Node.js + TypeScript + Express
├── frontend/     # React + Vite + Tailwind CSS
├── docs/         # Requisitos, login e middlewares
├── docker-compose.yml
├── .gitignore
└── README.md
```

Dentro de `backend/src/`:

```
├── config/       # Variáveis de ambiente
├── shared/       # Erros e tratamento global
├── modules/      # Um módulo por assunto (hoje: auth)
└── server.ts
```

---

## � git Versionamento

### Gitignore

O `.gitignore` já está configurado na raiz:

```
node_modules/
.env
dist/
uploads/
```

### Inicializar o Repositório

```bash
git init -b main
git add .
git commit -m "chore: estrutura inicial do projeto"
```

### Sequência dos Primeiros Commits (branch por tarefa)

```bash
# Branch inicial de ambiente
git switch -c feat/ambiente
git add .
git commit -m "chore: docker compose e API com rota de saúde"

# Commits de features
git commit -am "feat: schema inicial com usuário, cargo e colaborador"

# Merge na main e tag
git switch main
git merge feat/ambiente
git tag v0.0.1
```

### Backup no GitHub

```bash
# Crie um repositório privado no GitHub primeiro
git remote add origin git@github.com:seu-usuario/dashpulse.git
git push -u origin main --tags
```

Nas próximas vezes, basta `git push`.

---

## 📜 Regras de Versionamento

- ❌ **Nunca faça commit do `.env`**
- ✅ **Uma branch por tarefa** (`feat/login`, `feat/colaboradores`, `fix/calculo-horas`). A `main` fica sempre funcionando.
- ✅ **Commits pequenos**, com prefixos:
  - `chore:` (configuração)
  - `feat:` (funcionalidade)
  - `fix:` (correção)
- ✅ **Use tags nas entregas** (`v0.1.0` para o MVP)

---

## 🛠️ Próximos Passos

### Concluído

- ✅ **Login e sessão** (RF01, RF02): senha em hash, token de acesso de 15 minutos, refresh token e logout, veja [READMELogin.md](READMELogin.md)
- ✅ **Perfis e permissões nas rotas** (RF03), veja [READMEmiddleware.md](READMEmiddleware.md)
- ✅ **API de Cargos** (RF15), veja [READMEcargo.md](READMEcargo.md)
- ✅ **API de Colaboradores** (RF12, RF13), veja [READMEcolaborador.md](READMEcolaborador.md)
- ✅ **Registro de auditoria** (RF05) nos módulos atuais; os novos também precisam registrar
- ✅ **Ajustes de estabilidade** da API
- ✅ **Testes automatizados** do backend
- ✅ **Base do front-end e login**: proxy para a API, Tailwind, login, renovação da sessão e logout
- ✅ **Testes no GitHub Actions**
- ✅ **Telas de cargos e colaboradores** (RF13, RF15), com menu por perfil
- ✅ **Usuários e senhas** (RF04, RF06): convite e redefinição por e-mail, troca de senha, histórico de acessos e primeiro admin, veja [READMEusuario.md](READMEusuario.md)
- ✅ **Backup do banco** criptografado, com restauração testada, veja [READMEbackup.md](READMEbackup.md)
- ✅ **Importação de colaboradores** por planilha CSV, veja [READMEcolaborador.md](READMEcolaborador.md)
- ✅ **Exames e ASO** (RF18, RF19), só para ADMIN e RH, veja [READMEexame.md](READMEexame.md)
- ✅ **Férias e afastamentos** (RF17), com o prazo das férias de cada período, veja [READMEferias.md](READMEferias.md)
- ✅ **Faltas** (RF28), que reduzem as férias, veja [READMEfalta.md](READMEfalta.md)
- ✅ **Pendências** (RF20): vencimentos de exames, experiência, férias e estágio, veja [READMEpendencia.md](READMEpendencia.md)
- ✅ **Ponto** (RF21 a RF27): marcações lançadas à mão, horários, feriados, espelho de horas e banco de horas, com telas e "Meu ponto" para qualquer perfil. Ainda sem a importação do relógio (RF25) e sem a planilha mensal (RF29), veja [READMEponto.md](READMEponto.md)
- ✅ **Calendário e reuniões** (RF39 em parte, RF40 sem lembretes), veja [READMEcalendario.md](READMEcalendario.md)
- ✅ **Anexos** (RF14, comprovante do RF28 e ASO), só para ADMIN e RH, veja [READMEanexo.md](READMEanexo.md)
- ✅ **Histórico de cargos** (RF16): o que mudou, quando e por quem, na tela do cargo, só para ADMIN e RH, veja [READMEcargo.md](READMEcargo.md)
- ✅ **Dashboard** (RF07, RF08; RF10 e RF11 em parte): na tela inicial, os indicadores de cada perfil, o que precisa de atenção e os próximos 7 dias, veja [READMEcalendario.md](READMEcalendario.md)
- ✅ **Vales** (RF33 a RF35): tipos, fechamento mensal, pagamento e planilha, veja [READMEvales.md](READMEvales.md)
- ✅ **Acesso do funcionário** (RF42): "Meus dados" e as próprias pendências, só para consulta, veja [READMEfuncionario.md](READMEfuncionario.md)
- ✅ **Pedido de férias** (RF43, em parte): a pessoa pede, o ADMIN ou o RH responde, e a tela inicial avisa, veja [READMEsolicitacao.md](READMEsolicitacao.md)
- ✅ **Segundo fator no login** (RF45): código por e-mail e "lembrar deste aparelho", veja [READMEsegundofator.md](READMEsegundofator.md)

### O que falta para o MVP (v0.1.0, primeira versão em uso)

4. **Colocar no ar**: hospedagem da API e do banco, e-mail real, e backup agendado e copiado para fora do servidor. *Fica para o final do projeto: o código já está pronto para produção (Dockerfile, backup testado), e o desenvolvimento segue nos passos abaixo.*

A acessibilidade (RF44) vale desde a primeira tela.

### Depois do MVP

5. ✅ **Férias, exames e alertas** (RF17 a RF20): concluído, veja a lista acima
6. **Horas** (RF22 a RF25, RF28, RF29): faltas, ajustes e espelho de conferência já estão prontos (lista acima). Falta importar o arquivo do relógio (AFD) e gerar a planilha mensal em .xlsx, a partir de um AFD de amostra. *Também fica para o final do projeto.* O espelho oficial continua fora do sistema
7. ✅ **Anexos** (RF14, comprovantes do RF28 e ASO): concluído, veja a lista acima
8. **Solicitações e notificações do funcionário** (RF43): *em andamento.* O pedido de férias está pronto (lista acima); o envio de atestado está em construção, com o desenho na [especificação](superpowers/specs/2026-12-29-envio-atestado-design.md). Conforme o uso mostrar, o que ficou de fora do dashboard: gráficos (RF09), aviso por e-mail (RF10) e últimas alterações (RF11). Os vales (RF33 a RF35), o histórico de cargos (RF16), o dashboard (RF07, RF08) e o acesso do funcionário (RF42) estão prontos, veja a lista acima

### A confirmar com a empresa

1. Modelo do relógio, se exporta o arquivo AFD e se vem com programa de tratamento
2. O que a folha de horas em papel registra que o relógio não registra
3. Quem faz a folha de pagamento e o que precisa receber por mês
4. Número de funcionários
5. Se há sistema financeiro e acordo de banco de horas

---

## 🤝 Contribuição

1. Faça um fork do projeto
2. Crie uma branch (`git checkout -b feat/AmazingFeature`)
3. Commit suas mudanças (`git commit -m 'feat: Add AmazingFeature'`)
4. Push para a branch (`git push origin feat/AmazingFeature`)
5. Abra um Pull Request

---