# Calendário na tela inicial + módulo de reuniões (RF39, RF40)

## Contexto

O usuário quer ver na tela inicial, dia a dia, quem está de férias e o que está marcado (pedido de 21/12; RF39 e o "exibidos no calendário" do RF17). Na conversa de 22/12 ele decidiu:

- ADMIN, RH e GESTOR veem tudo; FUNCIONARIO vê quem está de férias e as reuniões para as quais foi convidado; FINANCEIRO vê férias e afastamentos (pagamentos e contas quando esses módulos existirem).
- Exames no calendário **só para ADMIN e RH** (mantém a decisão de 21/12).
- Reuniões passam a existir no sistema: **o RF40 deixa de ser "Não fazer"**. Cada reunião tem **convidados**; **ADMIN, RH e GESTOR criam**.
- Abordagem escolhida: **uma rota só, `GET /api/calendario?mes=AAAA-MM`**, que junta as fontes e filtra pelo perfil no servidor. As rotas que já existem não mudam.

Hoje: `Inicio.tsx` só mostra "Sua conta"; `/api/ausencias` atende só ADMIN, RH e GESTOR, sem filtro de datas; `/api/usuarios` é só do ADMIN (RH e GESTOR não conseguiriam escolher convidados por ela).

## Decisões que eu tomei (o usuário pode corrigir)

- **Convidados são usuários ativos** (só quem tem login abre o calendário). O nome mostrado é o do colaborador vinculado (`Colaborador.usuarioId`); sem vínculo, o e-mail.
- **Qualquer perfil pode ser convidado.** O FINANCEIRO e o FUNCIONARIO veem no calendário as reuniões em que são convidados (sem isso, convidá-los não teria efeito).
- **Editar e excluir:** ADMIN e RH, qualquer reunião; GESTOR, só as que criou (403 `EVENTO_DE_OUTRO`). Tudo na auditoria (RF05), com `{ anterior }` incluindo os convidados.
- **Data e horas separadas** (`data` + `horaInicio`/`horaFim` "HH:MM"), como a `Marcacao`, para o fuso não mudar o dia. A hora de fim precisa ser maior que a de início; reunião num dia só.
- **Fora desta entrega:** lembretes, e-mail aos convidados, reunião que se repete, confirmação de presença, visões semanal e diária.
- **Exames no calendário:** o vencimento do exame realizado mais recente de cada colaborador ativo (a mesma regra das pendências).
- **Ausências:** de colaboradores ativos que encostam no mês. O motivo vai só para ADMIN e RH.
- **Feriados** (já cadastrados) aparecem para todos: não são dado sensível e ajudam a ler o mês. Fácil de cortar.

| Perfil | Vê no calendário |
|---|---|
| ADMIN, RH | férias, afastamentos (com motivo), exames, todas as reuniões, feriados |
| GESTOR | férias, afastamentos (sem motivo), todas as reuniões, feriados |
| FINANCEIRO | férias, afastamentos (sem motivo), reuniões em que é convidado, feriados |
| FUNCIONARIO | férias, reuniões em que é convidado, feriados |

## Fluxo de trabalho

Branch `feat/calendario` a partir da `main`. Uma etapa por vez (ou de duas em duas, se o usuário pedir): mostrar o código na resposta antes de aplicar, comentários breves em pt-BR, o usuário faz os commits, sem menção ao Claude.

## Etapas

### 0. Documento e requisito
- `docs/superpowers/specs/2026-12-22-calendario-design.md` com este desenho.
- `docs/readmeDashPulse.md`: RF40 passa de "Não fazer" para "Fase 2 (reuniões com convidados, sem lembretes)"; tirar a linha "RF40: reuniões e lembretes ficam no Google Agenda"; RF39 em andamento.

### 1. Banco
`backend/prisma/schema.prisma`:
- `Evento`: id, titulo, data (DateTime), horaInicio, horaFim (String "HH:MM"), local?, descricao?, criadoPorId → Usuario, criadoEm; `@@index([data])`.
- `EventoParticipante`: id, eventoId → Evento (`onDelete: Cascade`), usuarioId → Usuario; `@@unique([eventoId, usuarioId])`, `@@index([usuarioId])`.
- Relações de volta em `Usuario`. Sem `@@map` (o `backup/testar.sh` confere os nomes dos models).
- `npm run prisma:generate`, `npx prisma migration plan --name eventos`, `npm run prisma:migrate` (rodar de `C:\`).
- Observação: no Supabase de teste, a migração pode exigir desligar de novo o gatilho `ensure_rls`.

### 2. Módulo `evento` (backend) — modelo: `cargo`
`backend/src/modules/evento/` com routes, controller, service, repository, interfaces, dto.
- Rotas em `/api/eventos`, todas com `autenticar` + `autorizar("ADMIN", "RH", "GESTOR")`:
  `GET /?mes=AAAA-MM`, `GET /convidaveis` (id e nome dos usuários ativos; declarada antes de `/:id`), `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id`.
- DTO Zod: titulo 1–120; data AAAA-MM-DD; horas HH:MM com fim > início; local até 120; descricao até 1000; `participantes`: lista de ids sem repetição, 1 a 100. Reaproveitar `shared/validation/texto.js` e `IdSchema`.
- Repository: `emTransacao` + `registrarAuditoria` (como `ausencia.repository.ts`); grava os participantes apagando e reinserindo na edição; confere dentro da transação que todos os convidados são usuários ativos (409 `CONVIDADO_INVALIDO`).
- Service: valida, aplica a regra do GESTOR (só as próprias) e traduz erros.
- Montar em `backend/src/app.ts`.
- Testes: `backend/test/unit/evento.service.test.ts` e `backend/test/api/evento.test.ts` (perfis, GESTOR em reunião alheia, convidado inativo, auditoria).

### 3. Módulo `calendario` (backend) — modelo: `pendencia`
- Regra pura em `backend/src/shared/regras/calendario.ts`: `fontesDo(perfil)` (o que cada perfil vê, conforme a tabela) e a montagem dos itens. Fica fácil incluir pagamentos e contas depois.
- `backend/src/modules/calendario/`: repository com consultas do mês (ausências que encostam no mês, vencimentos de exame, reuniões — todas ou só as do usuário convidado —, feriados), rodadas só para as fontes do perfil.
- `GET /api/calendario?mes=AAAA-MM` para todos os perfis logados. Resposta: lista de itens `{ tipo: FERIAS|AFASTAMENTO|EXAME|REUNIAO|FERIADO, inicio, fim, titulo, colaboradorNome?, horaInicio?, horaFim?, local?, motivo?, eventoId? }`.
- Testes: `backend/test/unit/calendario.test.ts` (regra) e `backend/test/api/calendario.test.ts` (o que cada um dos 5 perfis recebe; FUNCIONARIO só vê reunião em que é convidado; motivo só para ADMIN/RH).

### 4. Tela de reuniões (frontend)
- `frontend/src/api/eventos.ts` com `chamarApi`.
- `frontend/src/pages/Eventos.tsx` (lista do mês com `SeletorMes`, mês no endereço) e `EventoForm.tsx` (convidados numa lista de caixas de marcar com busca por nome, usando `Campo`). O botão excluir só aparece quando a pessoa pode.
- `frontend/src/eventoForm.ts` + `frontend/test/eventoForm.test.ts`.
- `paginas.ts`: "Reuniões" no grupo Geral para ADMIN, RH e GESTOR; rotas em `App.tsx` (`/eventos`, `/eventos/nova`, `/eventos/:id`).

### 5. Calendário na tela inicial (frontend)
- `frontend/src/api/calendario.ts`; `frontend/src/calendarioMes.ts` (montar as semanas do mês e distribuir os itens por dia, ausências cortadas no mês) + `frontend/test/calendarioMes.test.ts`.
- `frontend/src/components/Calendario.tsx`, em `Inicio.tsx` acima de "Sua conta":
  - Tela larga: grade de 7 colunas (tabela com cabeçalho dos dias da semana), até 3 itens por dia e "+N"; clicar num dia mostra a lista do dia abaixo.
  - Até 640 px: lista só dos dias que têm itens.
  - O mês fica no endereço (`?mes=`), com o `SeletorMes`.
  - Acessibilidade (RF44): dia como botão com `aria-label` ("15 de dezembro: 3 itens"); o tipo vem escrito, a cor só reforça; foco visível.
  - Cores por tipo como tokens novos em `index.css`, nos dois temas (nada de cores do Tailwind direto).

### 6. Documentação e fechamento
- `docs/READMEcalendario.md` (rotas, quem vê o quê, limitações); `CLAUDE.md` (módulos `evento` e `calendario`, lista de docs, frase do topo); `README.md` ("O que já funciona"); `readmeDashPulse.md` atualizado.
- PR `feat/calendario` → `main`, sem menção ao Claude.

## Verificação

- Backend: `npx tsc --noEmit`, `npx tsc -p test`, `npm test` (precisa do Docker e do `.env.test`).
- Frontend: `npm run lint`, `npm test`, `npm run build`.
- No Edge (playwright-core numa pasta temporária, `channel: 'msedge'`; segunda API na 3334 e Vite temporário na 5174, por causa do limite de login): criar uma reunião como GESTOR convidando um FUNCIONARIO; conferir o calendário com cada perfil (o FUNCIONARIO vê a reunião e as férias, não vê afastamento nem exame; o GESTOR não edita reunião do RH); 360 px, teclado e leitor de tela. No fim, inativar os usuários de teste e apagar os arquivos temporários.
