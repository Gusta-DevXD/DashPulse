# Solicitações de férias

A pessoa pede férias, o ADMIN ou o RH responde, e a aprovação já lança as férias (RF43). O porquê de cada escolha está na [especificação](superpowers/specs/2026-12-23-solicitacoes-design.md).

> **Status:** implementado só para férias. Migração `20261223T1928_solicitacoes`, que cria a tabela `Solicitacao`. O envio de atestado é a próxima parte.

## Como funciona

```text
ABERTA ──> APROVADA   lança as férias na mesma transação
       ──> RECUSADA   com motivo
       ──> CANCELADA  pela própria pessoa
```

1. **Minha conta > Minhas solicitações > Pedir férias:** início, fim e uma observação opcional.
2. **Recursos humanos > Solicitações** (ADMIN e RH): o pedido, o saldo da pessoa, os avisos e os botões de aprovar e recusar.
3. A resposta aparece no Início de quem pediu, até a pessoa abrir "Minhas solicitações".

## Rotas e permissões

| Rota | Quem | Respostas |
|---|---|---|
| `GET /api/solicitacoes/minhas` | qualquer logado | 200, 404 |
| `POST /api/solicitacoes` | qualquer logado | 201, 400, 404, 409 |
| `PATCH /api/solicitacoes/:id/cancelamento` | quem pediu | 200, 400, 404, 409 |
| `PATCH /api/solicitacoes/minhas/vistas` | qualquer logado | 200 |
| `GET /api/solicitacoes?status=` | ADMIN, RH | 200, 400 |
| `PATCH /api/solicitacoes/:id/resposta` | ADMIN, RH | 200, 400, 404, 409 |

Sem token a resposta é `401`; nas duas últimas, os outros perfis recebem `403`. O colaborador sai sempre do login, nunca da requisição. Cancelar o pedido de outra pessoa responde `404`, como se ele não existisse.

```bash
# Pede férias para quem está logado
curl -X POST http://localhost:3333/api/solicitacoes \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"inicio":"2027-03-01","fim":"2027-03-10","observacao":"Viagem"}'

# Recusa. Para aprovar: {"aprovada":true}
curl -X PATCH http://localhost:3333/api/solicitacoes/1/resposta \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"aprovada":false,"motivo":"Fechamento do mês"}'
```

## O que impede o pedido

| Situação | Resposta |
|---|---|
| Início antes de hoje ou a mais de um ano, ou fim antes do início | `400 VALIDACAO_INVALIDA` |
| Menos de 5 dias, só para CLT (art. 134) | `400 PERIODO_CURTO` |
| Início antes da admissão | `400 ANTES_DA_ADMISSAO` |
| Usuário sem colaborador ligado | `404 SEM_COLABORADOR` |
| Colaborador inativo | `409 COLABORADOR_INATIVO` |
| Já há férias ou afastamento nas datas | `409 AUSENCIA_SOBREPOSTA` |
| Já há falta nas datas | `409 FALTA_NO_PERIODO` |
| Já há outro pedido aberto nas datas | `409 PEDIDO_SOBREPOSTO` |

## Na resposta

- As datas são conferidas de novo. Se algo foi lançado depois do pedido, a aprovação responde `409` e o pedido continua aberto.
- Ninguém responde ao próprio pedido (`409 PROPRIO_PEDIDO`): é preciso outro ADMIN ou RH.
- Pedido já respondido ou cancelado não muda mais (`409 PEDIDO_ENCERRADO`).
- O pedido aberto de um colaborador desativado só pode ser recusado.

## Saldo e avisos

A regra fica em `backend/src/shared/regras/solicitacoes.ts`. O saldo é o que a pessoa terá no dia do início pedido, pela regra de `READMEferias.md`. Os avisos **não impedem** a aprovação:

- o pedido passa do saldo;
- faltam menos de 30 dias para o início (art. 135);
- parte dos dias passa do prazo para conceder e é paga em dobro (art. 137);
- o início já passou.

No estágio não há saldo, e só o último aviso se aplica.

## Auditoria

Criar, cancelar, aprovar e recusar ficam no `LogAuditoria`, com a entidade `Solicitacao`. As férias criadas guardam de qual pedido vieram (`detalhes`: `origem` e `solicitacaoId`). Marcar como vista não é registrado.

## Limitações conhecidas

- O pedido não acompanha mudanças posteriores: se o RH alterar ou excluir as férias aprovadas, vale o que está em "Férias e afastamentos".
- O RH ainda pode lançar férias para si mesmo em "Férias e afastamentos". A auditoria mostra.
- O sistema não confere a parte de pelo menos 14 dias nem o início perto de feriado ou folga (art. 134).
- Período com o prazo já vencido hoje não entra no saldo nem nos avisos.
- O GESTOR não responde: o cadastro não diz quem é da equipe dele.
- Não há aviso por e-mail: a novidade só aparece ao abrir o sistema.

## Testes

`backend/test/unit/solicitacoes.test.ts`, `backend/test/unit/solicitacao.service.test.ts`, `backend/test/api/solicitacao.test.ts`, `frontend/test/solicitacaoForm.test.ts` e `frontend/test/paginas.test.ts`.
