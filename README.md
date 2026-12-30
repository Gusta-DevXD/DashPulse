# DashPulse

[![CI](https://github.com/Gusta-DevXD/DashPulse/actions/workflows/ci.yml/badge.svg)](https://github.com/Gusta-DevXD/DashPulse/actions/workflows/ci.yml)

Sistema web de gestão de **RH e financeiro** para empresas, com acesso por perfil de usuário.

> **Em desenvolvimento.** Ainda não há versão publicada.

## O que já funciona

- **Acesso:** login com código por e-mail (obrigatório para Admin, RH e Financeiro), sessão com renovação, cinco perfis (Admin, RH, Financeiro, Gestor e Funcionário) e registro de auditoria.
- **Usuários:** convite e redefinição de senha por e-mail, troca de senha e histórico de acessos.
- **Colaboradores:** cadastro, importação de planilha (CSV), busca, edição, ativação e desativação.
- **Cargos:** cadastro com salário de referência e carga horária, e histórico de alterações (só Admin e RH).
- **Exames e ASO:** datas de realização e vencimento, com status calculado (só Admin e RH).
- **Férias e afastamentos:** períodos sem sobreposição e cálculo do prazo das férias de cada período aquisitivo.
- **Faltas:** dias de falta, com ou sem justificativa; as injustificadas reduzem as férias.
- **Anexos:** contrato e documentos do colaborador, comprovante da falta e ASO, em PDF, JPEG ou PNG de até 3 MB (só Admin e RH).
- **Pendências:** exames, fim da experiência, prazo das férias e fim do estágio que vencem nos próximos dias.
- **Ponto:** marcações lançadas à mão, horários, feriados, espelho e banco de horas.
- **Vales:** tipos, quem recebe, fechamento do mês com desconto das faltas, pagamento e planilha.
- **Dashboard:** na tela inicial, os indicadores de cada perfil, o que precisa de atenção, os próximos 7 dias e, para ADMIN e RH, as últimas alterações.
- **Calendário e reuniões:** o mês na tela inicial, conforme o perfil, e reuniões com convidados.
- **Acesso do funcionário:** cada pessoa consulta o próprio cadastro, férias, faltas, vales e pendências.
- **Solicitações:** a pessoa pede férias, e a aprovação do RH já lança o período.

O que falta, como a importação do relógio de ponto e o envio de atestado pelo funcionário, está no [roteiro](docs/readmeDashPulse.md).

## Tecnologias

| | |
|---|---|
| **Front-end** | React 19, Vite, Tailwind CSS 4, React Router |
| **Back-end** | Node.js, TypeScript, Express 5, Zod |
| **Banco de dados** | PostgreSQL 16, com `pg` nas consultas e Prisma 8 (RC) nas migrações |
| **Testes e entrega** | `node:test`, Vitest, GitHub Actions e Docker |

## Como rodar

Precisa de Node.js 24, Docker e Git.

```bash
git clone https://github.com/Gusta-DevXD/DashPulse.git
cd DashPulse
docker compose up -d            # banco de dados
```

**API**

```bash
cd backend
npm install
cp .env.example .env            # ajuste o .env antes de continuar (veja abaixo)
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed             # cria o admin de teste
npm run start:dev               # http://localhost:3333
```

No `.env`, use o banco do `docker-compose.yml` e gere uma chave própria:

```env
DATABASE_URL="postgresql://gestao:gestao_dev@localhost:5432/gestao"
JWT_SECRET="cole_a_chave_aqui"
```

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

**Front-end**, em outro terminal:

```bash
cd frontend
npm install
npm run dev                     # http://localhost:5173
```

Entre com `admin@empresa.com` / `123456` (só existe em banco local). O login pede um código. Sem SMTP configurado, ele aparece no terminal da API, como os e-mails de convite e de senha.

## Testes

```bash
cd backend
cp .env.test.example .env.test  # só na primeira vez
npm test
```

```bash
cd frontend
npm test
npm run lint
```

Os testes de rota **apagam todas as tabelas** e, por isso, só rodam num banco separado, terminado em `_teste`.

## Produção

Um serviço só: a API também entrega as telas. O [Dockerfile](Dockerfile) gera a aplicação e as imagens das migrações e do backup.

```bash
docker build -t dashpulse .
docker build --target migrar -t dashpulse-migrar .

docker run --rm -e DATABASE_URL="postgresql://..." dashpulse-migrar
docker run -d --name dashpulse --restart unless-stopped --env-file producao.env -p 127.0.0.1:3333:3333 dashpulse
docker exec dashpulse npm run -s admin:criar:dist -- pessoa@empresa.com   # primeiro admin
```

O login do admin pede um código por e-mail. Se o envio falhar, `admin:codigo:dist` mostra o código no terminal ([READMEsegundofator.md](docs/READMEsegundofator.md)).

O `producao.env` fica fora do repositório, com os valores **sem aspas**:

- Obrigatórias: `DATABASE_URL`, `JWT_SECRET`, `APP_URL` (com `https`), `SMTP_HOST` e `EMAIL_REMETENTE`.
- Banco em outro servidor: `DATABASE_CA`, com o certificado (PEM) da autoridade do banco e as quebras de linha escritas como `\n`. Se ele estiver numa rede privada, como a do Docker, dá para dispensar com `DATABASE_SEM_TLS=true`.
- Conforme o ambiente: `SMTP_USER`, `SMTP_PASS`, `SMTP_PORT` e `TRUST_PROXY`.

O HTTPS fica por conta de um proxy na frente. Informe em `TRUST_PROXY` quantos proxies há, e rode uma instância só.

### Backup

O banco inteiro vai para um arquivo criptografado, e o teste restaura esse arquivo num PostgreSQL temporário:

```bash
docker build --target backup -t dashpulse-backup .
docker run --rm --env-file backup.env -v dashpulse-backups:/backups dashpulse-backup                          # faz
docker run --rm --env-file backup.env -v dashpulse-backups:/backups dashpulse-backup bash /backup/testar.sh   # testa
```

O `backup.env`, também fora do repositório, tem a `DATABASE_URL` e a `BACKUP_SENHA`. **Guarde a senha também fora do servidor:** sem ela, os backups não abrem. Veja como restaurar em [READMEbackup.md](docs/READMEbackup.md).

## Problemas comuns

- **Login responde 401 sem motivo:** veja se não há outro PostgreSQL na porta 5432 (comum no Windows).
- **O código do login não chega:** confira o spam. Em desenvolvimento, sem SMTP, ele sai no terminal da API.
- **A API não sobe:** a mensagem "Variáveis de ambiente inválidas" diz o que corrigir no `.env`.
- **A sessão cai ao recarregar:** o cookie exige HTTPS fora do `localhost`.

## Documentação

| Assunto | Arquivo |
|---|---|
| Requisitos e roteiro | [readmeDashPulse.md](docs/readmeDashPulse.md) |
| Login e sessão | [READMELogin.md](docs/READMELogin.md) |
| Segundo fator no login | [READMEsegundofator.md](docs/READMEsegundofator.md) |
| Perfis e proteção de rotas | [READMEmiddleware.md](docs/READMEmiddleware.md) |
| Usuários e senhas | [READMEusuario.md](docs/READMEusuario.md) |
| API de cargos | [READMEcargo.md](docs/READMEcargo.md) |
| API de colaboradores | [READMEcolaborador.md](docs/READMEcolaborador.md) |
| Exames e ASO | [READMEexame.md](docs/READMEexame.md) |
| Férias e afastamentos | [READMEferias.md](docs/READMEferias.md) |
| Faltas | [READMEfalta.md](docs/READMEfalta.md) |
| Anexos | [READMEanexo.md](docs/READMEanexo.md) |
| Pendências | [READMEpendencia.md](docs/READMEpendencia.md) |
| Ponto e banco de horas | [READMEponto.md](docs/READMEponto.md) |
| Tela inicial, calendário e reuniões | [READMEcalendario.md](docs/READMEcalendario.md) |
| Vales | [READMEvales.md](docs/READMEvales.md) |
| Acesso do funcionário | [READMEfuncionario.md](docs/READMEfuncionario.md) |
| Solicitações de férias | [READMEsolicitacao.md](docs/READMEsolicitacao.md) |
| Backup e restauração | [READMEbackup.md](docs/READMEbackup.md) |
| Ambiente de teste (Vercel + Supabase) | [READMEvercel.md](docs/READMEvercel.md) |

## Contribuição

Uma branch por tarefa (`feat/...`, `fix/...`), commits pequenos com prefixo (`feat:`, `fix:`, `docs:`...) e pull request para a `main`. Nunca envie um `.env`.

## Licença

[MIT](LICENSE)
