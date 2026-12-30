# CLAUDE.md

Este arquivo orienta o Claude Code (claude.ai/code) ao trabalhar neste repositório.

O DashPulse é um sistema de gestão de RH e financeiro. No backend já existem login com código por e-mail, verificação do token, autorização por perfil, gestão de usuários e senhas e os CRUDs de cargos, colaboradores, exames e férias/afastamentos, além das faltas, a lista de pendências e o ponto (marcações, horários, feriados, espelho e banco de horas), as reuniões, o calendário, as últimas alterações, os anexos, os vales, o acesso do funcionário aos próprios dados e as solicitações de férias e de atestado; o frontend tem login em duas etapas, sessão, logout, página inicial com o dashboard de cada perfil, menu por perfil e as telas de usuários, senha, cargos, colaboradores, exames, férias, faltas, pendências, ponto (com a planilha mensal de horas), reuniões, o calendário, os anexos, os vales, "Meus dados" e as solicitações. Os demais módulos de negócio ainda não foram implementados.

## Documentação

- `README.md`: instalação, produção e problemas comuns, para quem usa o projeto.
- `docs/readmeDashPulse.md`: requisitos funcionais (RF01–RF45, marcados como MVP / Antes de dados reais / Fase 2 / 2ª etapa / Sob demanda / Ideia futura / Não fazer / Cortado) e acesso por perfil. **É a fonte do que construir.**
- `docs/READMELogin.md`: como o login foi implementado, passo a passo, com os casos de teste manual.
- `docs/READMEsegundofator.md`: código por e-mail no login (RF45): quem usa, limites, aparelho lembrado, `admin:codigo` e o que fazer ao publicar.
- `docs/READMEmiddleware.md`: `autenticar` / `autorizar`, as decisões deles e como proteger uma rota.
- `docs/READMEusuario.md`: usuários, links de senha, primeiro admin e e-mail.
- `docs/READMEcargo.md`: rotas, campos, histórico de alterações e limitações do CRUD de cargos.
- `docs/READMEexame.md`: exames e ASO: rotas, status calculado e por que só ADMIN e RH acessam.
- `docs/READMEferias.md`: férias e afastamentos: rotas, sobreposição, regra do período concessivo e limitações.
- `docs/READMEfalta.md`: faltas (RF28): rotas, conflito com férias e como reduzem as férias (art. 130).
- `docs/READMEanexo.md`: arquivos do colaborador, da falta e do exame: rotas, limites e auditoria do download.
- `docs/READMEvales.md`: vales (RF33 a RF35): tipos, fechamento mensal, pagamento e a regra do cálculo.
- `docs/READMEfuncionario.md`: acesso do funcionário (RF42): "Meus dados", as próprias pendências e como ligar o usuário ao colaborador.
- `docs/READMEsolicitacao.md`: pedido de férias e envio de atestado pelo funcionário (RF43): rotas, quem responde, lançamento, saldo e avisos.
- `docs/READMEpendencia.md`: vencimentos de exames, experiência, férias e estágio, calculados a cada consulta; exames só para ADMIN e RH.
- `docs/READMEcolaborador.md`: rotas, campos, regra do estágio, importação por planilha e limitações do CRUD de colaboradores.
- `docs/READMEponto.md`: marcações, horários, feriados, espelho, banco de horas e planilha mensal (RF21–RF27, RF29): regra de cálculo, rotas e limitações.
- `docs/READMEcalendario.md`: tela inicial (dashboard, últimas alterações e calendário) e reuniões: rotas, o que cada perfil vê e limitações.
- `docs/READMEbackup.md`: backup criptografado do banco, teste e restauração.
- `docs/READMEvercel.md`: ambiente de teste na Vercel + Supabase: arquitetura, variáveis, limitações e o que fazer antes de dados reais.

Se algum README divergir do código, vale o código.

### Requisitos que afetam o backend

- Perfis: `ADMIN` (tudo: configuração, usuários, permissões, relatórios), `FINANCEIRO` (pagamentos, vales, contas a pagar), `RH` (cadastro, exames, férias, faltas, ponto), `GESTOR` (consultas e aprovações), `FUNCIONARIO` (**apenas os próprios dados**, RF42; a exceção é o calendário, onde vê quem está de férias).
- RF02: sessão com expiração e logout.
- RF05: registrar quem criou, editou ou excluiu dados (`LogAuditoria`). Edição e exclusão guardam a linha anterior em `detalhes` (`{ anterior }`); login, falha de login (só de e-mail existente), logout e reutilização de refresh token também são registrados, com o IP. Leituras não são auditadas, exceto o download de anexo (`BAIXAR`).
- Escopo do MVP: acesso (RF01–RF06), colaboradores (RF12, RF13), cargos (RF15) e acessibilidade (RF44). O ponto é marcado no relógio da empresa; o sistema guarda marcações lançadas à mão (RF21), calcula o espelho e o banco de horas e gera a planilha do mês (RF29). A importação do AFD do relógio ainda não existe. A ordem está em "Próximos Passos" do `docs/readmeDashPulse.md`.
- Em produção a própria API entrega as telas (`Dockerfile` na raiz), numa instância só.

## Comandos

`backend/` e `frontend/` são projetos npm independentes; não há `package.json` na raiz.

```bash
docker compose up -d          # PostgreSQL 16 na porta 5432 (na raiz do repositório)

# backend/ (primeira vez: npm install e copiar .env.example para .env)
npm run prisma:generate       # prisma contract emit: regenera prisma/schema.json e schema.d.ts
npx prisma migration plan --name <nome>  # cria a migração a partir do schema.prisma
npm run prisma:migrate        # prisma db migrate: só aplica as migrações já criadas
npm run prisma:seed           # cria/atualiza admin@empresa.com / 123456 (ADMIN); só em banco local e fora de NODE_ENV=production
npm run start:dev             # API em http://localhost:3333
npm run start:watch           # o mesmo, reiniciando a cada alteração
npm run start:dist            # tsc para dist/ e depois node dist/server.js
npm start                     # node dist/server.js, com as variáveis do ambiente
npm run admin:criar -- email  # primeiro admin (ou recupera o acesso): imprime o link de senha
npm run admin:codigo -- email # e-mail fora do ar: mostra o código do login em andamento de um ADMIN
npx tsc --noEmit              # checagem de tipos
npx tsc -p test               # checagem de tipos dos testes
npm test                      # testes de regras e de rotas; precisa do Docker e do .env.test
npm run test:unit             # só as regras, sem banco nem .env
npm run test:api              # só as rotas, no banco gestao_teste

# frontend/
npm run dev                   # http://localhost:5173, com proxy de /api para a porta 3333
npm run build                 # tsc -b && vite build
npm run lint                  # eslint; o backend não tem linter
npm test                      # vitest run
```

O backend usa `node:test` com `tsx`; o frontend usa Vitest. Os testes do frontend ficam em `frontend/test/`, um arquivo por parte testada, fora do `src/`. `test/unit/` testa as regras sem banco. `test/api/` sobe a API com `criarApp()` numa porta livre, contra o banco `gestao_teste`, que `test/preparar-banco.ts` cria e migra. Os testes de rota apagam todas as tabelas, e `test/trava.ts` só aceita um banco local terminado em `_teste`. Eles rodam um arquivo por vez porque dividem o banco; as funções de apoio ficam em `test/api/ajuda.ts`; o `logar` de lá já lê o código no e-mail de teste.

O CI (`.github/workflows/ci.yml`) roda, em pull requests e na `main`, os tipos e testes do backend (com PostgreSQL) e o lint, os testes e o build do frontend, e constrói as imagens do `Dockerfile`, subindo a aplicação num banco vazio e fazendo, testando e restaurando um backup.

### Variáveis de ambiente

`src/config/env.ts` valida o ambiente com Zod e encerra o processo se algo estiver errado. Leia as variáveis pelo `env` exportado, não por `process.env`.

| Variável | Regra |
|---|---|
| `DATABASE_URL` | URL de conexão. Local: `postgresql://gestao:gestao_dev@localhost:5432/gestao` |
| `DATABASE_CA` | Opcional: certificado (PEM) do banco hospedado; liga o SSL conferido. Sem `sslmode` na `DATABASE_URL`. Obrigatório se o banco não for local |
| `DATABASE_SEM_TLS` | Opcional: `true` dispensa o certificado; só para banco em rede privada (ex: a do Docker) |
| `DB_POOL_MAX` | Opcional, padrão 10: conexões por instância; em serverless, use poucas |
| `JWT_SECRET` | Pelo menos 32 caracteres; sem valor reserva |
| `PORT` | Opcional, padrão 3333 |
| `HOST` | Opcional, padrão `127.0.0.1`; use `0.0.0.0` para atender a rede |
| `TRUST_PROXY` | Opcional, padrão 0: quantos proxies há na frente da API |
| `PASTA_TELAS` | Opcional: build do frontend que a API entrega; a imagem já define |
| `APP_URL` | Endereço do site nos links de senha; padrão `http://localhost:5173`, `https` em produção |
| `SMTP_*`, `EMAIL_REMETENTE` | E-mail. Sem `SMTP_HOST`, fora de produção, sai no terminal; em produção é obrigatório |

Os valores de exemplo do `.env.example` precisam ser trocados: o secret de amostra é curto demais para passar na validação.

Se o login responder 401 sem motivo, veja se não há outro PostgreSQL na porta 5432 (comum no Windows): o seed e a API podem estar usando um banco diferente do container.

## Arquitetura

### Backend (Express 5, TypeScript, ESM)

O `package.json` tem `"type": "module"` e o `tsconfig.json` usa `module: nodenext`, então **imports relativos precisam da extensão `.js`**, mesmo em arquivos `.ts`. O desenvolvimento roda com `tsx`.

```
src/
├── config/env.ts
├── shared/
│   ├── arquivos/           # leitura e conferência do arquivo enviado (anexos e atestado)
│   ├── database/           # pool.ts, transacao.ts, auditoria.ts, ausencias.ts, faltas.ts e anexos.ts (gravados por mais de um módulo)
│   ├── email/              # enviador (SMTP ou terminal), injetável em criarApp()
│   ├── errors/app-error.ts
│   ├── limites/            # contador dos limites de tentativa, no banco
│   ├── tarefas/            # trabalhos após a resposta, que o desligamento espera
│   ├── telas/              # entrega o build do frontend (só com PASTA_TELAS)
│   ├── regras/             # regras usadas por mais de um módulo
│   ├── validation/         # checagens Zod compartilhadas
│   └── middlewares/error-handler.ts
├── modules/<modulo>/
│   ├── routes/          # composition root
│   ├── controllers/     # entrada e saída HTTP
│   ├── services/        # regras de negócio e validação Zod
│   ├── repositories/    # SQL
│   ├── providers/       # bcrypt, JWT, refresh token
│   ├── middlewares/
│   ├── interfaces/      # contratos
│   └── dto/             # schemas Zod
├── app.ts               # criarApp(): monta os módulos; o errorHandler vem por último
└── server.ts            # chama criarApp() e abre a porta
```

Há vinte e dois módulos: `auth`, `usuario`, `cargo`, `colaborador`, `exame`, `ausencia`, `falta`, `anexo` (arquivos, só ADMIN e RH), `pendencia` (só leitura, com a regra em `shared/regras/pendencias.ts`), `feriado`, `horario`, `marcacao`, `horas` (espelho, só leitura, regra em `shared/regras/horas.ts` e `espelho.ts`) `banco` (banco de horas, regra em `shared/regras/banco.ts`), `evento` (reuniões), `calendario` (só leitura, regra em `shared/regras/calendario.ts`), `alteracao` (últimas alterações, só leitura da `LogAuditoria`, regra em `shared/regras/alteracoes.ts`), `tipo-vale`, `vale` (quem recebe qual vale), `fechamento-vale` (o mês dos vales, regra em `shared/regras/vales.ts`; só ADMIN e FINANCEIRO fecham e pagam), `solicitacao` (pedidos de férias e atestados; a aprovação faz o lançamento, regras em `shared/regras/solicitacoes.ts` e `atestados.ts`) e `meu` (só leitura, os dados do próprio usuário: o colaborador sai do login, nunca da URL). Use `cargo` como modelo para um CRUD:

- `cargoRoutes(cargoService?)` cria o repository e o service, injeta pelos construtores e aceita um service substituto.
- Services dependem apenas de `interfaces/`, não de classes concretas. Peça só os métodos usados (`Pick<...>`, como em `criarAutenticar`).
- Controllers repassam o `req.body`; o service valida. Não têm `try/catch`.
- Respostas usam o envelope `{ ok: true, data }` ou `{ ok: false, error }`.
- Erros: lance `AppError(status, codigo, mensagem)`; a mensagem chega ao cliente. O Express 5 encaminha rejeições assíncronas ao `errorHandler`, que transforma qualquer outro erro em um 500 genérico.

Os caminhos com letra de unidade minúscula (`c:`) quebram o Prisma e o Vitest no Windows: rode os comandos a partir de `C:`.

O `LoginSchema` tira os espaços das pontas e converte o e-mail para minúsculas antes de uma busca exata, então os e-mails precisam ser gravados em minúsculas, senão o usuário não consegue entrar.

### Autenticação e autorização

**Uma rota nova é pública até receber o `autenticar`.**

```ts
import { autenticar } from "../../auth/autenticar.js"; // já montado

router.post("/", autenticar, autorizar("ADMIN", "RH"), controller.criar.bind(controller));
```

- `POST /api/auth/login` (pública, a cada 15 min, até 5 falhas por conta em cada IP, 30 por IP e 20 por conta) devolve um JWT (HS256, 15 min) e o cookie `refreshToken`, ou `{ etapa: "CODIGO", desafio, enviado }`, sem sessão, quando a conta pede o código. `GET /api/auth/me` e `POST /api/auth/logout` são protegidas.
- Segundo fator (RF45): `POST /api/auth/login/codigo` confere o código e abre a sessão. Obrigatório para `EXIGE_SEGUNDO_FATOR` (`shared/regras/acesso.ts`), opcional para os outros (`Usuario.pedirCodigo`). O desafio não é um JWT, para nunca valer como token de acesso. O que muda senha, e-mail, perfil ou status chama `esquecerAparelhos`.
- `POST /api/auth/refresh` (pública, identificada pelo cookie) troca o refresh token a cada uso e dá mais 7 dias. O banco guarda só o hash (`SessaoRefresh`). Reusar um token gasto há mais de 10s encerra todas as sessões, então o frontend deve fazer uma renovação por vez.
- O cookie é `SameSite=Strict` e `Secure`: o frontend precisa de proxy (mesma origem), não de CORS.
- O token leva `v`, a `versaoSessao` do usuário, e o `autenticar` recusa quando ela mudou. Somar 1 derruba as sessões de todos os dispositivos: é o que fazem o logout, a definição e a troca de senha, o seed, a mudança de e-mail, perfil ou status pelo admin e a desativação do colaborador ligado.
- `autenticar` lê `Authorization: Bearer`, busca o usuário no banco e preenche `req.usuario = { id, email, perfil }`. O perfil vem do banco, não do token.
- `ADMIN` não passa automaticamente: inclua na lista de `autorizar(...)`.
- `Usuario.senhaHash` nulo é convite não aceito. Links de senha são criados pelo `LinkSenha` (uso único, só o hash no banco).
- Checagens de dono ("o funcionário só vê os próprios registros") ficam em cada service, não no middleware.

### Banco de dados: Prisma para o schema, `pg` para as consultas

O Prisma 8 (RC) é usado só para o contrato e as migrações. As consultas em execução, inclusive o seed, são SQL parametrizado em um `Pool` do `pg`, porque o `@prisma/client` v8 não foi publicado. Não importe um client do Prisma.

- `prisma/schema.prisma` é a fonte da verdade; `prisma/schema.json` e `schema.d.ts` são gerados, não edite.
- Tabelas e colunas mantêm as maiúsculas do Prisma e precisam de aspas duplas no SQL: `"Usuario"`, `"senhaHash"`.
- Todos os módulos usam o `pool` de `shared/database/pool.ts`. Alterações com auditoria (RF05) rodam em `emTransacao` e chamam `registrarAuditoria` com o mesmo `client`.
- `backup/` tem os scripts da imagem de backup (estágio `backup` do `Dockerfile`). O `testar.sh` exige no backup uma tabela com o nome de cada `model` do `schema.prisma`: um `@@map` quebraria essa checagem.

### Frontend (React 19, Vite)

Tailwind 4 e React Router. A API não tem CORS: o `vite.config.ts` faz proxy de `/api`, e em produção a API entrega o build (`shared/telas/`), na mesma origem, por causa do cookie. A CSP de lá só aceita a própria origem: fonte, script ou imagem de fora precisa entrar nela.

```
src/
├── api/           # api.ts chama a API, com a sessão; um arquivo por módulo usa o chamarApi
├── pages/         # uma tela por arquivo
├── components/    # Layout (menu), Titulo, Campo, Falha, Aviso
├── *Form.ts       # validação dos formulários, fora das telas com teste em test/
├── paginas.ts     # telas do menu e o que cada perfil pode
├── estilos.ts     # classes do Tailwind repetidas entre as telas
└── App.tsx        # rotas e recuperação da sessão
```

- Telas chamam a API por `chamarApi`, que envia o token e, após um 401, renova a sessão e repete a chamada uma vez.
- Tela nova: entra em `PAGINAS` (`paginas.ts`, com os mesmos perfis da rota da API) e em `telas` (`App.tsx`). O menu e `podeAlterar` só organizam a interface: quem barra o acesso é a API.
- A validação do formulário só antecipa os erros comuns; a mensagem da API é mostrada na tela. Campos usam o `Campo`, que liga rótulo, dica e erro (RF44).
- O dashboard (`components/Painel.tsx`) só usa rotas que já existem. Cartão novo: nome e tela em `CARTOES`, perfis em `POR_PERFIL` (`painel.ts`) e o valor em `conteudos` (`Painel.tsx`). As últimas alterações são um bloco à parte (`UltimasAlteracoes.tsx`), com os textos em `alteracoes.ts`: assunto novo entra lá e na regra da API.
- O filtro e a página da lista de colaboradores ficam no endereço (`filtroColaboradores.ts`).
- A importação de colaboradores lê o CSV no navegador (`importacao.ts`) e envia JSON. Só duas rotas recebem arquivo, `POST /api/anexos` e `POST /api/solicitacoes/atestados` (`express.raw`, até 3 MB). No atestado, `fotos.ts` reduz a foto antes do envio.
- A planilha mensal de horas é montada no navegador (`planilhaHoras.ts`) com a `write-excel-file`, carregada com `import()` no clique. Use só a entrada `universal-single-thread`: as outras do navegador criam um Web Worker, que a CSP bloqueia.
- O token de acesso fica só na memória; não use `localStorage`. A renovação é uma por vez, inclusive entre abas (`navigator.locks`), e o logout avisa as outras abas (`BroadcastChannel`).
- As cores são tokens em `index.css` (`bg-fundo`, `text-suave`, `bg-principal`...), com tema claro e escuro (`light-dark()`; a escolha do menu fica em `tema.ts`); não escreva cores do Tailwind direto nas telas (a exceção é o vermelho do botão de excluir).

## Convenções

- Nomes do domínio, comentários, mensagens da API e documentação são em português (`buscarPorEmail`, `senhaHash`, `perfil`). Comentários são breves e explicam o funcionamento do código.
- Uma branch por tarefa (`feat/...`, `fix/...`), mantendo a `main` funcionando. Commits pequenos com os prefixos `chore:`, `feat:`, `fix:`, `refactor:` ou `docs:`; tags marcam as entregas.
- Comandos do Prisma recriam `.agents/`, `.claude/`, `.cursor/` e `.devin/`. Elas estão no `.gitignore` de propósito e não devem ser commitadas, então o que for colocado em `.claude/` não é compartilhado pelo git.

## Agent skills

### Issue tracker

As tarefas ficam no GitHub Issues de `Gusta-DevXD/DashPulse`. Veja `docs/agents/issue-tracker.md`.

### Triage labels

Etiquetas padrão: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. Veja `docs/agents/triage-labels.md`.

### Domain docs

Contexto único: `GLOSSARY.md` e `docs/adr/` na raiz. Veja `docs/agents/domain.md`.
