# Ponto, espelho, banco de horas e planilha mensal (RF21–RF27, RF29)

O ponto é marcado no relógio da empresa (Relógio de Ponto Biométrico C108U, software Logic Ponto, que exporta PDF, xlsx e AFD). O DashPulse guarda as marcações, calcula o espelho de cada dia, acumula o banco de horas e gera a planilha do mês. **A importação do arquivo do relógio (AFD) ainda não existe**: hoje as marcações são lançadas à mão (`origem = MANUAL`).

## Como o cálculo funciona

A regra é pura, em `backend/src/shared/regras/` (`horas.ts`, `espelho.ts`, `banco.ts`), e o teste `espelho.test.ts` reproduz o espelho de novembro/2026 do Logic Ponto (totais iguais ao PDF).

- **Carga**: a jornada do **horário** do colaborador no dia da semana (minutos).
- **Trabalhado**: soma dos pares (saída − entrada) das marcações do dia, em ordem. Número ímpar de marcações: o último ficou sem par e o dia vem com `incompleto`.
- **Extras** = max(trabalhado − carga, 0). **Faltas** = max(carga − trabalhado, 0). **Saldo do dia** = extras − faltas.
- **Dia sem carga** (`semCarga`): feriado, antes da admissão, férias/afastamento, falta justificada (abono) e futuro (depois de hoje, ou hoje ainda sem marcação). Trabalhar nesses dias conta tudo como extra. Hoje, com marcação, o dia ainda está aberto: não tem falta, só os extras que já passaram da carga.
- **Banco de horas** = saldo dos dias fechados (do início do controle até **ontem**) + lançamentos manuais.
- Tudo em minutos inteiros; as datas são `AAAA-MM-DD`. Sem tolerância (CLT art. 58 §1º permite 5 min por marcação e 10 por dia): fica como parâmetro futuro.

## Rotas

| Rota | Perfis | O que faz |
|---|---|---|
| `GET /api/horas/espelho?colaboradorId&de&ate` | ADMIN, RH, GESTOR | Espelho do período (até 366 dias) |
| `GET /api/horas/equipe?mes` | ADMIN, RH, GESTOR | O mês (`AAAA-MM`, obrigatório) de toda a equipe, para a planilha |
| `GET /api/horas/meu-espelho?de&ate` | qualquer logado | Espelho de quem está logado; o `colaboradorId` na URL é ignorado (RF42) |
| `GET /api/banco-horas?colaboradorId` | ADMIN, RH, GESTOR | Saldo do banco |
| `GET /api/banco-horas/meu` | qualquer logado | Saldo de quem está logado |
| `PUT /api/banco-horas/inicio/:colaboradorId` | ADMIN, RH | Data de início do controle `{ data }` |
| `GET/POST /api/banco-horas/ajustes`, `DELETE /api/banco-horas/ajustes/:id` | ADMIN, RH | Lançamentos manuais (têm motivo, por isso o GESTOR não vê) |
| `/api/marcacoes` (GET lista `?colaboradorId&de&ate`, `GET/PUT/DELETE /:id`, POST) | ADMIN, RH (GESTOR consulta) | Batidas do ponto |
| `/api/horarios` e `PUT /api/horarios/colaborador/:id` `{ horarioId }` | ADMIN, RH (GESTOR consulta) | Horários e o vínculo com o colaborador |
| `/api/feriados` (`?ano`) | ADMIN, RH (GESTOR consulta) | Feriados |

Erros que a tela mostra: `COLABORADOR_SEM_HORARIO` (409, ligue um horário), `SEM_INICIO_CONTROLE` (409, defina o início), `HORARIO_EM_USO` (409), `HORARIO_REPETIDO`, `FERIADO_REPETIDO`, `MARCACAO_REPETIDA`, `SALDO_INICIAL_REPETIDO` (409), `ANTES_DA_ADMISSAO` e `ANTES_DO_INICIO` (400).

## Banco de horas: o ponto de partida

Não há marcações de antes do sistema, então somar desde a admissão daria um saldo negativo falso. Por isso cada colaborador tem `controleHorasDesde`: só os dias dessa data em diante entram. O saldo que a pessoa já tinha entra como um lançamento `SALDO_INICIAL` (um só); correções, pagamentos e descontos são `AJUSTE`, com sinal (crédito soma, débito desconta, até 24 h por lançamento). Lançamentos anteriores ao início são recusados. Todo lançamento e a mudança do início são auditados (RF05, com `{ anterior }`).

Folgar um dia usando o banco não tem tipo próprio: o dia sem marcação já vira falta e desconta do saldo. Pagar horas do banco em dinheiro está fora do sistema (RF32).

## Planilha mensal (RF29)

Em "Espelho de ponto", ADMIN, RH e GESTOR baixam o mês em .xlsx, com os mesmos números do espelho:

- **Baixar planilha de todos**: a aba "Resumo", com uma linha por pessoa, e uma aba por pessoa, com os dias e o total.
- **Baixar planilha**: só a aba do colaborador que está na tela.

O que esperar do arquivo:

- **Quem entra no de todos**: os ativos admitidos até o fim do mês e os inativos com alguma marcação nele, com o aviso para conferir as faltas após a saída. Quem não tem horário ligado aparece só no Resumo, sem horas.
- **Horas** são números, no formato `[hh]:mm`, e dá para somar. O **saldo** é texto com sinal, porque o Excel não mostra hora negativa.
- **Marcação incompleta** não impede o download: o dia leva o aviso, e o Resumo conta os dias incompletos.
- **Mês atual** sai como parcial, no título e no nome do arquivo (`horas-2026-12-parcial.xlsx`). Mês futuro não tem botão.
- Leva só o nome da pessoa, sem CPF. É de conferência: não substitui o espelho oficial do relógio.

O arquivo é montado no navegador (`frontend/src/planilhaHoras.ts`), com a biblioteca `write-excel-file`, que só é baixada no clique. O download não é auditado, como a consulta ao espelho.

## Telas

Menu "Ponto": **Espelho de ponto** (equipe, com a planilha mensal; ADMIN e RH também configuram horário, início e lançamentos do colaborador), **Meu ponto** (qualquer usuário, só os próprios dados), **Marcações** (lançar e excluir; para corrigir uma batida, exclua e lance de novo), **Horários** e **Feriados**. As datas e o colaborador escolhidos ficam no endereço da página. As horas (batida, jornada e lançamentos) aceitam HH:MM ou só números ("0830" é 08:30), porque o teclado numérico do celular não tem ":". O mês muda pelo campo ou pelas setas de mês anterior e seguinte.

## Limitações

- Editar um horário recalcula também os meses passados (não há histórico de horários).
- Sem tolerância de 5/10 minutos e sem banco com validade (zerar após X meses).
- A edição de feriado e de marcação existe na API, mas a tela só inclui e exclui.
- Um colaborador novo ou antigo só aparece no espelho depois de ter um horário ligado.
- O GESTOR não vê o tipo nem o motivo das ausências: o espelho mostra só "Férias ou afastamento" (LGPD).
- O sistema não guarda a data de desligamento: na planilha, as faltas de quem saiu contam até o fim do mês. Inativo sem nenhuma marcação no mês não entra.
- Não há fechamento do mês: mudar uma marcação ou um horário muda a próxima planilha. O arquivo traz a data em que foi gerado.
- As colunas da planilha podem mudar quando a contabilidade disser o que precisa receber.
- Fica para o final: importar o AFD do relógio (precisa de um arquivo de amostra para ver se traz CPF ou PIS).
