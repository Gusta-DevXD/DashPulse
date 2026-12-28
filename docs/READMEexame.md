# Exames e ASO

Primeira parte do passo 5 do roteiro (RF18 e RF19; o RF20, aviso de vencimento, vem na tela de pendências). Registra os exames ocupacionais de cada colaborador, com registro de quem criou, editou ou excluiu (RF05).

> **Status:** implementado. Migração `20261221T1456_exames`, que cria a tabela `Exame`.

## Rotas e permissões

| Rota | Perfis | Respostas |
|---|---|---|
| `GET /api/exames?colaboradorId=&status=` | ADMIN, RH | 200, 400 |
| `GET /api/exames/:id` | ADMIN, RH | 200, 400, 404 |
| `POST /api/exames` | ADMIN, RH | 201, 400 |
| `PUT /api/exames/:id` | ADMIN, RH | 200, 400, 404 |
| `DELETE /api/exames/:id` | ADMIN, RH | 200, 400, 404 |

Sem token a resposta é `401`. FINANCEIRO, GESTOR e FUNCIONARIO recebem `403` em tudo, inclusive na consulta: exame é dado de saúde (LGPD). Na futura tela de pendências eles vão ver só que há um exame vencido, sem detalhes.

- `colaboradorId` e `status` (`PENDENTE`, `REALIZADO` ou `VENCIDO`) são opcionais. Sem eles, vêm todos os exames, sem paginação.
- A lista vem ordenada pelo nome do colaborador e, dentro dele, do exame mais recente para o mais antigo, com os pendentes primeiro.
- Colaborador inexistente responde `400` (`COLABORADOR_INVALIDO`). Colaborador desativado é aceito, porque o demissional acontece no desligamento.

## Campos

| Campo | Regra |
|---|---|
| `colaboradorId` | Obrigatório, de um colaborador existente |
| `tipo` | `ADMISSIONAL`, `PERIODICO`, `RETORNO_TRABALHO`, `MUDANCA_FUNCAO` ou `DEMISSIONAL` (NR-7) |
| `dataRealizacao` | Opcional, `AAAA-MM-DD`, até hoje. Vazia: exame agendado ou ainda por fazer |
| `dataVencimento` | Opcional, `AAAA-MM-DD`, posterior à realização. Vazia: não precisa ser refeito |
| `observacao` | Opcional, até 500 caracteres. Sem resultado clínico: só a clínica ou o agendamento, por exemplo |

A resposta traz também `colaboradorNome` e `status`.

```json
{ "colaboradorId": 3, "tipo": "PERIODICO", "dataRealizacao": "2026-01-10", "dataVencimento": "2027-01-10" }
```

O `PUT` substitui o exame inteiro: um campo opcional que não vier é apagado.

## Status

Calculado a cada consulta, em `src/shared/regras/exame.ts`, e nunca gravado:

| Status | Quando |
|---|---|
| `PENDENTE` | Sem data de realização |
| `VENCIDO` | Realizado, com vencimento antes de hoje |
| `REALIZADO` | Realizado, sem vencimento ou com vencimento de hoje em diante |

"Hoje" é a data em Brasília (`America/Sao_Paulo`), para o status não virar à meia-noite em UTC (21h no Brasil).

## Telas

**Recursos humanos > Exames e ASO**, só para ADMIN e RH: lista com filtro de status (que fica no endereço), cadastro, edição e exclusão com confirmação. O formulário oferece os colaboradores ativos; na edição, o colaborador desativado de um exame antigo continua na lista. Na edição, o bloco **ASO** guarda o arquivo ([anexos](READMEanexo.md)).

## Limitações conhecidas

- O formulário carrega no máximo 100 colaboradores ativos (o limite de uma página da API). Com mais gente, é preciso trocar a lista por uma busca.
- A lista de exames não é paginada.
- O sistema não sugere o vencimento pela periodicidade da NR-7: quem cadastra informa a data.

## Decisões

1. **Nos campos, só datas, sem resultado clínico.** Para alertar vencimentos, as datas bastam. O ASO em arquivo, se anexado, é restrito a ADMIN e RH, com download auditado.
2. **Status calculado, não gravado:** não fica desatualizado com a passagem dos dias e não precisa de rotina agendada.
3. **Excluir apaga a linha.** A auditoria guarda o exame como estava (`{ anterior }`), como em cargos. Os arquivos dos anexos ficam guardados à parte (veja [READMEanexo.md](READMEanexo.md)).
