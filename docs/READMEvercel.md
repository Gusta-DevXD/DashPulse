# Ambiente de teste na Vercel + Supabase

Ambiente **de teste**, no ar sem custo, para mostrar o sistema e experimentar enquanto a hospedagem definitiva não é decidida. O caminho de produção continua sendo o Docker (veja o [README](../README.md)).

> **Só dados fictícios por enquanto.** Antes de entrar qualquer dado real, faça tudo o que está em [Antes de dados reais](#antes-de-dados-reais).

## Como ficou

```
navegador ──► dashpulse-web.vercel.app    (frontend: telas + rewrite de /api)
                    │ /api/*
                    ▼
              dashpulse-api.vercel.app    (backend: uma função serverless, região gru1)
                    │ SSL conferido
                    ▼
              Supabase (PostgreSQL 17, sa-east-1, só o banco: a Data API está desligada)
```

São dois projetos Vercel Hobby, um por pasta (`frontend/` e `backend/`). O navegador só fala com o domínio do frontend, que repassa `/api` para a API: assim o cookie do refresh token continua na mesma origem (`SameSite=Strict`), sem CORS. O e-mail sai pela Brevo (SMTP).

## O que mudou no código

| Arquivo | Para quê |
|---|---|
| `backend/api/index.js` | Entrada da função: exporta o `criarApp()` (o `server.ts` não é usado), liga o `waitUntil` e fecha as conexões paradas antes de a função ser congelada (`attachDatabasePool`) |
| `backend/vercel.json` | Região `gru1`, build `tsc` para `dist/`, tudo vai para `/api`, inclui o binário do `bcrypt` |
| `frontend/vercel.json` | Rewrite de `/api` para a API, rotas do React para o `index.html`, cabeçalhos (CSP, HSTS...) |
| `shared/tarefas/segundo-plano.ts` | `definirEsperaExterna`: a Vercel pode congelar a função logo após a resposta, então o envio de e-mail é registrado no `waitUntil` |
| `shared/database/ssl.ts` | `DATABASE_CA`: liga o SSL com o certificado conferido |
| `DB_POOL_MAX` | Conexões por instância. Em serverless, poucas (3) |

## Variáveis da API

Só no ambiente **Production** do projeto da API, todas marcadas como *Sensitive*:

| Variável | Valor |
|---|---|
| `DATABASE_URL` | URL do pooler do Supabase na porta **6543** (modo transação), **sem** `sslmode`. A 5432 (modo sessão) aceita só 15 conexões ao mesmo tempo: use-a só nas migrações |
| `DATABASE_CA` | Certificado da autoridade do Supabase (PEM, com as quebras escritas como `\n`) |
| `JWT_SECRET` | Pelo menos 32 caracteres |
| `APP_URL` | `https://dashpulse-web.vercel.app` (com `https`, senão a API não sobe). Se o domínio do frontend mudar, troque aqui e faça um redeploy da API |
| `TRUST_PROXY` | `1` |
| `DB_POOL_MAX` | `3` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | SMTP da Brevo |
| `EMAIL_REMETENTE` | Remetente verificado na Brevo |

Em produção, a API exige `https` no `APP_URL` e o `SMTP_HOST`. O frontend não precisa de variável.

## Montar do zero

1. **Supabase:** crie o projeto em `sa-east-1` com a **Data API desligada**. Baixe o certificado em *Database Settings > SSL*.
2. **Migrações:** aplique com `npm run prisma:migrate` apontando a `DATABASE_URL` para o Supabase, na porta 5432. O Supabase cria um gatilho (`ensure_rls`) que quebra a migração: veja [Armadilhas](#armadilhas).
3. **Brevo:** crie a conta e verifique o remetente. **Não ative** o bloqueio de IPs não autorizados: a Vercel não tem IP fixo.
4. **Vercel, API:** importe o repositório com *Root Directory* `backend` e as variáveis acima.
5. **Vercel, frontend:** outro projeto, com *Root Directory* `frontend`. Confira que o `destination` do rewrite em `frontend/vercel.json` aponta para o domínio da API.
6. **Primeiro admin:** rode `npm run admin:criar -- email` **na sua máquina**, com `DATABASE_URL`, `DATABASE_CA` e `APP_URL` do ambiente de teste em variáveis de sessão. O link é de uso único e vale 48 h: não o cole em chat nem em log.

Enquanto o teste não for mesclado, defina a *Production Branch* dos dois projetos (*Settings > Environments > Production*) como `feat/teste-vercel`. Depois do PR, volte para `main`.

## Código do ADMIN pelo terminal

Para quando o e-mail não sai. Guarde `DATABASE_URL`, `JWT_SECRET` e `APP_URL` do ambiente de teste em `backend/supabase.env` (fora do git), com os valores sem `<` nem `>`. Entre no site com e-mail e senha, pare na tela do código e rode em `backend/`, no PowerShell:

```powershell
$env:DATABASE_CA = Get-Content -Raw C:\caminho\do\certificado.crt
npx tsx --env-file=supabase.env src/scripts/codigo-admin.ts pessoa@empresa.com
```

O `npm run admin:codigo` não serve aqui: ele lê o `.env`, que aponta para o banco local. Se o site recusar o código, o `JWT_SECRET` do arquivo não é o da API.

## O que foi verificado no ar

- `/saude` responde 200 e confirma o banco com SSL conferido.
- Login, renovação, logout e e-mail de "esqueci a senha" (chega pela Brevo).
- CRUD de cargo, colaborador, exame e férias, com as validações (400 e 409). Cada alteração aparece no `LogAuditoria`, com o registro anterior e o **IP real** do usuário.
- F5 em rotas internas e em `/definir-senha`: sem 404 e sem erro de CSP.
- Limite de login: depois de 5 falhas, a conta é bloqueada naquele IP, e outra rede continua entrando.

## Limitações do teste

- **Limite geral (600 por minuto) e o da renovação da sessão em memória, por instância.** Os do login e das senhas ficam no banco (`LimiteTentativa`) e valem para todas.
- **Sem backup.** O plano grátis do Supabase não guarda cópias.
- **Os anexos contam no limite do banco** (500 MB no Supabase Free): cerca de 160 arquivos de 3 MB.
- **O Supabase Free pausa o projeto após 7 dias sem uso.** O primeiro acesso depois disso falha até ele retomar.
- **O plano Hobby da Vercel proíbe uso comercial.**
- **Limite de tempo por consulta:** na porta 6543 vale o do Supabase (2 min), não os 5 s do `pool.ts`. A API desiste de esperar em 6 s, mas a consulta pode continuar no banco.
- **Memória da Vercel:** a função fica ligada uns 10 s depois da última consulta, para fechar as conexões. Isso conta na cota do plano Hobby (360 GB-h por mês); acima dela, a Vercel pode pausar o site.
- **Cold start:** a primeira chamada depois de um tempo parado leva alguns segundos.
- **O login de ADMIN, RH e FINANCEIRO depende da Brevo:** cada código gasta um envio do limite diário do plano.
- **`admin:codigo` precisa do `JWT_SECRET` da API.** A Vercel não mostra variável *Sensitive*: guarde o valor num cofre de senhas. Sem ele, defina outro na Vercel e faça um *Redeploy*. As sessões abertas se renovam sozinhas e os aparelhos lembrados continuam valendo: só recomeça o login quem estava na tela do código.
- **Brevo sem domínio próprio e sem IP fixo:** o remetente é uma conta de e-mail comum, com aviso de DKIM/DMARC. O e-mail pode cair em spam.
- **Sem indexação:** o `robots.txt` da API bloqueia buscadores.

## Antes de dados reais

- [ ] Religar o gatilho `ensure_rls` e **ligar o RLS nas 25 tabelas** (ele está desligado de propósito).
- [ ] Plano pago do Supabase e da Vercel (uso comercial, sem pausa).
- [ ] **Backup** agendado e copiado para fora ([READMEbackup.md](READMEbackup.md)).
- [ ] Domínio da empresa, com DKIM e DMARC no e-mail de envio.
- [x] Segundo fator no login ([READMEsegundofator.md](READMEsegundofator.md)).
- [x] Contador do limite de login compartilhado entre instâncias (tabela `LimiteTentativa`).
- [ ] Revisão de LGPD (há dados de saúde: exames, ASO e atestados anexados; definir o prazo de guarda).

## Armadilhas

- **A migração falha no Supabase:** o gatilho `ensure_rls` liga o RLS em toda tabela nova e a migração do Prisma tropeça. Foi desligado com `ALTER EVENT TRIGGER ensure_rls DISABLE`. Se ele for religado, novas migrações podem exigir desligar de novo.
- **A API não sobe com `APP_URL` sem `https`:** a validação de produção do `env.ts` recusa.
- **`/saude` responde 503, "Banco indisponível.":** veja se o projeto do Supabase não está pausado e se a `DATABASE_URL` da Vercel usa a porta 6543. Depois de trocar a variável, faça um *Redeploy*.
- **`/api/saude` dá 404:** a rota de saúde é `/saude`, na própria API (`dashpulse-api.vercel.app/saude`).
- **O domínio antigo da API só redireciona (307):** use o `dashpulse-api.vercel.app`.
- **Link de senha:** vale 48 h e é de uso único; abrir um link de admin ainda não usado redefine a senha.
