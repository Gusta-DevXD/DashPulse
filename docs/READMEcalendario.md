# Tela inicial, calendário e reuniões

Dashboard (RF07, RF08), últimas alterações (RF11) e calendário por mês ou por semana (RF39) na tela inicial, e cadastro de reuniões com convidados (RF40).

> **Status:** implementado. Migração `20261222T1947_eventos`, que cria as tabelas `Evento` e `EventoParticipante`. O dashboard não tem tabela própria; a única rota feita para ele é a das últimas alterações.

## Dashboard

No topo da tela inicial ficam os cartões, "Precisa de atenção" e "Próximos 7 dias". São montados no frontend (`components/Painel.tsx`, com as contas em `painel.ts`), só com rotas que já existiam: quem filtra os dados por perfil continua sendo cada rota.

| Cartão | Perfis | Rota | Leva a |
|---|---|---|---|
| Vencidas | todos menos o FUNCIONARIO | `/api/pendencias?dias=30` | Pendências |
| Vencem em 30 dias | todos menos o FUNCIONARIO | a mesma busca | Pendências |
| Fora hoje | todos menos o FUNCIONARIO | `/api/calendario` | Férias e afastamentos (o FINANCEIRO não tem o link) |
| Colaboradores ativos | ADMIN, RH, FINANCEIRO | `/api/colaboradores?ativo=true` | Colaboradores |
| Reuniões em 7 dias | GESTOR, FUNCIONARIO | `/api/calendario` | Reuniões (o FUNCIONARIO não tem o link) |
| De férias hoje | FUNCIONARIO | `/api/calendario` | sem link |
| Meu banco de horas | FUNCIONARIO | `/api/banco-horas/meu` | Meu ponto |

- O cartão só tem link se o perfil abre a tela (`paginas.ts`).
- O que vence hoje conta em "Vencem em 30 dias", não em "Vencidas".
- "Fora hoje" são as férias e os afastamentos que incluem hoje. Falta não conta.
- "Precisa de atenção" mostra até 5 pendências, as vencidas primeiro. O FUNCIONARIO, no lugar, vê "Minhas pendências", só as próprias (`READMEfuncionario.md`).
- "Próximos 7 dias" vai de hoje a hoje + 6: reuniões, feriados e as férias e afastamentos que começam no período. Vencimento de exame fica só em "Precisa de atenção", para ADMIN e RH.
- Cada bloco carrega e falha sozinho.
- Sem colaborador ligado, sem início do controle ou sem horário, o cartão do banco de horas explica, em vez de mostrar zero.

## Últimas alterações

Bloco do Início só para ADMIN e RH, entre "Próximos 7 dias" e o calendário: o que mudou, de quem, quando e quem fez. O nome do colaborador leva ao cadastro.

`GET /api/alteracoes`, só ADMIN e RH, sem parâmetros. Respostas: 200, 401, 403. Devolve as 8 operações mais recentes que o perfil vê, lidas da `LogAuditoria` (regra em `src/shared/regras/alteracoes.ts`).

| Campo | Conteúdo |
|---|---|
| `quando`, `autor` | data e hora; e-mail de quem fez |
| `entidade`, `acao` | ex.: `Falta`, `EXCLUIR` |
| `tipo` | `FERIAS`, `AFASTAMENTO` ou `ATESTADO`; `null` nos outros assuntos |
| `nome` | do colaborador ou do registro; `null` se não houver |
| `colaboradorId` | `null` se não for de um colaborador |
| `quantidade` | 1; na importação, quantas pessoas |

- Aparecem: colaboradores, cargos, férias e afastamentos, faltas, exames, anexos, reuniões, feriados, horários, ajustes de horas, tipos de vale, vales, fechamento dos vales e respostas às solicitações. Alterações de usuários, só para o ADMIN.
- Não aparecem: acessos, senhas, convites, downloads, marcações de ponto e o que o funcionário pede ou cancela. Entidade ou ação nova só entra quando for incluída na regra (`MOSTRA`) e nos textos da tela (`frontend/src/alteracoes.ts`).
- O que foi salvo na mesma operação vira uma linha: aprovar férias não repete o lançamento, e a importação mostra só o total.
- O valor alterado, o motivo e o nome do arquivo nunca saem da API.

## Calendário

`GET /api/calendario?mes=AAAA-MM`, para todos os perfis logados. Sem `mes`, vale o mês atual. Respostas: 200, 400, 401.

A API junta as fontes e filtra pelo perfil. O que o perfil não vê não é enviado (`src/shared/regras/calendario.ts`).

| Perfil | Férias | Afastamentos | Motivo | Exames | Reuniões | Feriados |
|---|---|---|---|---|---|---|
| ADMIN, RH | sim | sim | sim | sim | todas | sim |
| GESTOR | sim | sim | não | não | todas | sim |
| FINANCEIRO | sim | sim | não | não | só como convidado | sim |
| FUNCIONARIO | sim | não | não | não | só como convidado | sim |

- Férias e afastamentos: só de colaboradores ativos, inclusive os que começam antes ou terminam depois do mês.
- Exames: o vencimento do exame realizado mais recente de cada colaborador ativo, como nas pendências.

Cada item tem `tipo` (`FERIAS`, `AFASTAMENTO`, `EXAME`, `REUNIAO` ou `FERIADO`), `inicio`, `fim` (inclusive) e `titulo`. Conforme o tipo, também `colaboradorNome`, `motivo`, `eventoId`, `horaInicio`, `horaFim` e `local`.

## Reuniões

| Rota | Perfis | Respostas |
|---|---|---|
| `GET /api/eventos?mes=AAAA-MM` | ADMIN, RH, GESTOR | 200, 400 |
| `GET /api/eventos/convidaveis` | ADMIN, RH, GESTOR | 200 |
| `GET /api/eventos/:id` | ADMIN, RH, GESTOR | 200, 400, 404 |
| `POST /api/eventos` | ADMIN, RH, GESTOR | 201, 400, 409 |
| `PUT /api/eventos/:id` | ADMIN, RH, GESTOR | 200, 400, 403, 404, 409 |
| `DELETE /api/eventos/:id` | ADMIN, RH, GESTOR | 200, 400, 403, 404 |

Sem token a resposta é `401`. FINANCEIRO e FUNCIONARIO recebem `403`: veem só as suas reuniões, no calendário.

| Campo | Regra |
|---|---|
| `titulo` | Obrigatório, até 120 caracteres |
| `data` | `AAAA-MM-DD` |
| `horaInicio`, `horaFim` | `HH:MM`; o fim depois do início |
| `local` | Opcional, até 120 caracteres |
| `descricao` | Opcional, até 1000 caracteres |
| `participantes` | Ids de usuários ativos, de 1 a 100, sem repetir |

```json
{ "titulo": "Alinhamento", "data": "2026-12-28", "horaInicio": "10:00", "horaFim": "11:00", "participantes": [4, 6] }
```

- O `PUT` substitui a reunião inteira, inclusive a lista de convidados.
- ADMIN e RH alteram qualquer reunião. O GESTOR, só as que marcou (`403 EVENTO_DE_OUTRO`).
- Convidado inativo ou inexistente: `409 CONVIDADO_INVALIDO`.
- O nome mostrado é o do colaborador vinculado ao usuário; sem vínculo, o e-mail.
- Criação, edição e exclusão vão para a auditoria (RF05). Edição e exclusão guardam `{ anterior }`, com os convidados.

## Telas

- **Início:** no topo, só quando há novidade, o bloco "Solicitações" (`READMEsolicitacao.md`); depois, o dashboard, as últimas alterações (ADMIN e RH) e o calendário, por mês ou por semana, com o período no endereço (`?mes=2026-12` ou `?semana=2026-12-27`). Em área larga aparece a grade, e o dia escolhido é detalhado embaixo; em área estreita, a lista dos dias com algo marcado. A semana vai de domingo a sábado e mostra todos os itens; a grade do mês corta em 3 por dia. Cada tipo vem escrito, sem depender só da cor.
- **Geral > Reuniões** (ADMIN, RH e GESTOR): lista do mês, criação, edição e exclusão com confirmação. O formulário busca convidados pelo nome.

## Limitações conhecidas

- Sem visão diária separada (o detalhe do dia faz esse papel), grade de horas, lembretes, e-mail aos convidados, reunião que se repete ou confirmação de presença.
- Reunião acontece num dia só, e a API não confere choque de horário.
- A descrição não aparece no calendário: quem é só convidado não a vê.
- Ao desativar um colaborador, as ausências dele somem também dos meses passados.
- Para editar uma reunião com convidado desativado, é preciso desmarcá-lo.
- Pagamentos e contas a pagar entram quando esses módulos existirem.
- Dashboard sem gráficos (RF09: não há despesas nem pagamentos no sistema) e sem aviso por e-mail (RF10).
- Os números do dashboard são buscados ao abrir a tela e não se atualizam sozinhos. As últimas alterações também.
- Últimas alterações: salvar sem mudar nada aparece como "alterado", e mudança de salário aparece só como cadastro alterado. Não há tela com a lista completa.
- A busca das últimas alterações lê até 2.000 registros, os mais novos. Levou 22 ms com 100 mil registros na auditoria e 36 ms com 500 mil (mediana, banco local), sem índice próprio.

## Decisões

1. **Uma rota só para o calendário,** com o filtro por perfil no servidor.
2. **Exames só para ADMIN e RH:** é dado de saúde (LGPD).
3. **Data e horas separadas,** como na marcação de ponto, para o fuso não mudar o dia.
4. **Convidados são usuários,** porque só quem tem login abre o calendário.
5. **Dashboard montado no frontend,** para a permissão continuar só na rota de cada dado. Se a tela ficar lenta, vale criar uma rota única. As últimas alterações têm rota própria porque a auditoria não pode ir inteira ao navegador.
6. **A visão semanal usa a rota do mês,** uma ou duas vezes, quando a semana passa de um mês para o outro. Assim não há outra rota nem outro filtro por perfil.
