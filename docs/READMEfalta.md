# Faltas

Primeira parte do passo 6 do roteiro (RF28). Registra os dias em que um colaborador faltou, com ou sem justificativa, e usa as faltas injustificadas para reduzir as férias (CLT, art. 130). Quem criou, editou ou excluiu fica registrado (RF05).

> **Status:** implementado. Migração `20261221T1721_faltas`, que cria a tabela `Falta`. O comprovante (atestado em arquivo) é um [anexo](READMEanexo.md). As faltas também podem vir de um atestado enviado pela pessoa e aprovado (`READMEsolicitacao.md`).

## Rotas e permissões

| Rota | Perfis | Respostas |
|---|---|---|
| `GET /api/faltas?colaboradorId=&justificada=` | ADMIN, RH, GESTOR | 200, 400 |
| `GET /api/faltas/:id` | ADMIN, RH, GESTOR | 200, 400, 404 |
| `POST /api/faltas` | ADMIN, RH | 201, 400, 409 |
| `PUT /api/faltas/:id` | ADMIN, RH | 200, 400, 404, 409 |
| `DELETE /api/faltas/:id` | ADMIN, RH | 200, 400, 404 |

Sem token a resposta é `401`. FINANCEIRO e FUNCIONARIO recebem `403` em tudo.

- O GESTOR consulta para acompanhar a equipe, mas recebe as faltas **sem o `motivo`**, que pode ser um atestado (LGPD).
- `colaboradorId` e `justificada` (`true` ou `false`) são filtros opcionais. A lista vem da data mais recente para a mais antiga, sem paginação.
- A resposta traz `colaboradorNome`.

## Campos

| Campo | Regra |
|---|---|
| `colaboradorId` | Obrigatório, de um colaborador existente (ativo ou não; estagiário também) |
| `data` | `AAAA-MM-DD`, um dia só, da admissão até hoje. Data futura só existe quando vem de um atestado aprovado |
| `justificada` | Obrigatório, `true` ou `false`. Atestado ou abono: a falta fica registrada, mas não reduz as férias |
| `motivo` | Opcional, até 500 caracteres. A tela pede para não registrar diagnóstico nem CID |

```json
{ "colaboradorId": 3, "data": "2026-12-10", "justificada": false }
```

O `PUT` substitui a falta inteira: sem `motivo`, o motivo atual é apagado. Vários dias seguidos são vários lançamentos.

### Recusas que dependem do banco

| Situação | Resposta |
|---|---|
| Colaborador não existe | `400 COLABORADOR_INVALIDO` |
| Data antes da admissão | `400 ANTES_DA_ADMISSAO` |
| Já há falta desse colaborador no mesmo dia | `409 FALTA_DUPLICADA` |
| O dia cai dentro de férias ou afastamento | `409 FALTA_EM_AUSENCIA` |

No sentido contrário, férias ou afastamento por cima de um dia com falta também são recusados (`409 FALTA_NO_PERIODO`, no módulo de férias). Na edição, a própria falta não conta. A conferência e a gravação acontecem numa transação que trava o colaborador, como nas férias.

## Efeito nas férias

A regra fica em `src/shared/regras/ferias.ts` (`diasDeDireito`). Só as faltas **injustificadas** que caem dentro do período aquisitivo contam:

| Faltas injustificadas no período | Dias de férias |
|---|---|
| até 5 | 30 |
| 6 a 14 | 24 |
| 15 a 23 | 18 |
| 24 a 32 | 12 |
| mais de 32 | perde o direito |

O direito reduzido vira o saldo do período, e o prazo para começar as férias (`iniciarAte`) acompanha. A tela de pendências mostra "Começar 24 dias de férias", por exemplo. Veja `READMEferias.md` e `READMEpendencia.md`.

## Tela

**Recursos humanos > Faltas**: lista com filtro de situação (que fica no endereço) e etiqueta "Justificada" ou "Injustificada". ADMIN e RH cadastram, editam e excluem com confirmação. O GESTOR vê a lista sem a coluna de motivo e sem links. O formulário oferece os colaboradores ativos; na edição, o colaborador desativado de uma falta antiga continua na lista, e a data não aceita dias futuros.

## Limitações conhecidas

- **Meia falta, atraso e horas** não existem: a falta é sempre um dia inteiro. As horas vêm com a importação do relógio.
- **Falta e feriado ou folga** não são conferidos no lançamento manual. No atestado aprovado, folgas do horário e feriados não viram falta.
- O formulário carrega no máximo 100 colaboradores ativos, e a lista não é paginada.

## Decisões

1. **`justificada` em vez de um tipo "atestado".** O que importa para a lei é se a falta conta ou não para as férias.
2. **Um dia por falta,** com uma restrição única por colaborador e data. Facilita contar e filtrar.
3. **Falta e ausência não se misturam.** Quem está de férias ou afastado não falta: a conferência vale nos dois módulos.
4. **O motivo fica escondido do GESTOR,** como nas férias. Excluir apaga a linha, e a auditoria guarda a falta como estava (`{ anterior }`). Os arquivos dos anexos ficam guardados à parte (veja [READMEanexo.md](READMEanexo.md)), e trocar o colaborador leva os anexos junto.
