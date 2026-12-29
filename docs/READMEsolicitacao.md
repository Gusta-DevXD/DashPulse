# Solicitações: férias e atestado

A pessoa pede férias ou envia um atestado, o ADMIN ou o RH responde, e a aprovação já faz o lançamento (RF43). O porquê de cada escolha está nas especificações das [férias](superpowers/specs/2026-12-23-solicitacoes-design.md) e do [atestado](superpowers/specs/2026-12-29-envio-atestado-design.md).

> **Status:** implementado. Migrações `20261223T1928_solicitacoes`, que cria a tabela `Solicitacao`, e `20261229T1719_atestados`, que acrescenta o tipo, o lançamento e o arquivo.

## Como funciona

```text
ABERTA ──> APROVADA   lança as férias, as faltas ou o afastamento na mesma transação
       ──> RECUSADA   com motivo
       ──> CANCELADA  pela própria pessoa; o arquivo do atestado sai da tela
```

1. **Minha conta > Minhas solicitações > Pedir férias:** início, fim e uma observação opcional.
2. **Minha conta > Minhas solicitações > Enviar atestado:** primeiro dia, último dia e o arquivo. Só para dias inteiros.
3. **Recursos humanos > Solicitações** (ADMIN e RH): o pedido, os avisos e os botões de aprovar e recusar. Nas férias, também o saldo; no atestado, o arquivo e a escolha de como lançar.
4. A resposta aparece no Início de quem pediu, até a pessoa abrir "Minhas solicitações".

## Rotas e permissões

| Rota | Quem | Respostas |
|---|---|---|
| `GET /api/solicitacoes/minhas` | qualquer logado | 200, 404 |
| `POST /api/solicitacoes` | qualquer logado | 201, 400, 404, 409 |
| `POST /api/solicitacoes/atestados?inicio=&fim=` | qualquer logado | 201, 400, 404, 409, 413, 415, 429 |
| `GET /api/solicitacoes/:id/arquivo` | quem enviou, ADMIN, RH | 200, 400, 404 |
| `PATCH /api/solicitacoes/:id/cancelamento` | quem pediu | 200, 400, 404, 409 |
| `PATCH /api/solicitacoes/minhas/vistas` | qualquer logado | 200 |
| `GET /api/solicitacoes?status=` | ADMIN, RH | 200, 400 |
| `PATCH /api/solicitacoes/:id/resposta` | ADMIN, RH | 200, 400, 404, 409 |

Sem token a resposta é `401`; nas duas últimas, os outros perfis recebem `403`. O colaborador sai sempre do login, nunca da requisição. Cancelar o pedido de outra pessoa ou baixar o arquivo dela responde `404`, como se ele não existisse.

```bash
# Pede férias para quem está logado
curl -X POST http://localhost:3333/api/solicitacoes \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"inicio":"2027-03-01","fim":"2027-03-10","observacao":"Viagem"}'

# Envia um atestado. O corpo é o arquivo, como em READMEanexo.md
curl -X POST "http://localhost:3333/api/solicitacoes/atestados?inicio=2026-12-28&fim=2026-12-30" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/pdf" \
  -H "X-Nome-Arquivo: atestado.pdf" --data-binary @atestado.pdf

# Recusa. Para aprovar férias: {"aprovada":true}
# Para aprovar atestado: {"aprovada":true,"lancamento":"FALTAS"} ou "AFASTAMENTO"
curl -X PATCH http://localhost:3333/api/solicitacoes/1/resposta \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"aprovada":false,"motivo":"Fechamento do mês"}'
```

## O que impede o pedido de férias

| Situação | Resposta |
|---|---|
| Início antes de hoje ou a mais de um ano, ou fim antes do início | `400 VALIDACAO_INVALIDA` |
| Menos de 5 dias, só para CLT (art. 134) | `400 PERIODO_CURTO` |
| Início antes da admissão | `400 ANTES_DA_ADMISSAO` |
| Usuário sem colaborador ligado | `404 SEM_COLABORADOR` |
| Colaborador inativo | `409 COLABORADOR_INATIVO` |
| Já há férias ou afastamento nas datas | `409 AUSENCIA_SOBREPOSTA` |
| Já há falta nas datas | `409 FALTA_NO_PERIODO` |
| Já há outro pedido de férias aberto nas datas | `409 PEDIDO_SOBREPOSTO` |

## O que impede o envio do atestado

| Situação | Resposta |
|---|---|
| Começa depois de hoje ou há mais de 90 dias, termina antes de começar ou passa de 180 dias | `400 VALIDACAO_INVALIDA` |
| Início antes da admissão | `400 ANTES_DA_ADMISSAO` |
| Usuário sem colaborador ligado | `404 SEM_COLABORADOR` |
| Colaborador inativo | `409 COLABORADOR_INATIVO` |
| Já há outro atestado aberto nas datas | `409 PEDIDO_SOBREPOSTO` |
| Mais de 5 envios em 24 horas, contando os cancelados | `429 LIMITE_DE_ENVIOS` |
| Arquivo fora das regras dos anexos (PDF, JPEG ou PNG, até 3 MB) | as mesmas de [READMEanexo.md](READMEanexo.md#envio) |

Falta, férias ou afastamento já lançados nas datas **não** impedem o envio: quem resolve é o RH, na resposta. A tela não pede observação, diagnóstico nem CID.

A tela refaz toda foto antes de enviar (`frontend/src/fotos.ts`): lado maior de 2.000 pixels, em JPEG. Assim a foto cabe em 3 MB e perde a localização gravada pelo celular. Se o navegador não conseguir abrir a imagem, vai a original, se couber.

## Na resposta

- As datas são conferidas de novo. Se algo foi lançado depois do pedido, a aprovação responde `409` e o pedido continua aberto.
- Ninguém responde ao próprio pedido (`409 PROPRIO_PEDIDO`): é preciso outro ADMIN ou RH.
- Pedido já respondido ou cancelado não muda mais (`409 PEDIDO_ENCERRADO`).
- O pedido aberto de um colaborador desativado só pode ser recusado.

## Como o atestado é lançado

Quem aprova escolhe, com a sugestão já marcada: até 15 dias corridos, faltas; acima disso, afastamento. A regra fica em `backend/src/shared/regras/atestados.ts`.

| Situação nas datas | Faltas justificadas | Afastamento |
|---|---|---|
| Nada lançado | Cria uma falta por dia de trabalho | Cria o afastamento |
| Já há falta | Passa a justificada e mantém o motivo que tinha | A falta sai, e a auditoria guarda como era |
| Já há férias ou afastamento | `409`, e o atestado continua aberto | `409`, e o atestado continua aberto |

- **Dias que viram falta:** com horário cadastrado, pula folgas e feriados; sem horário, pula só os feriados. Os dias futuros do atestado também contam. Sem nenhum dia de trabalho nem falta para justificar, a resposta é `409 SEM_DIA_DE_TRABALHO`.
- **Motivo gravado:** "Atestado médico". O GESTOR e o FINANCEIRO não o recebem.
- **Avisos para o RH:** enviado depois do início, falta já lançada, férias ou afastamento nas datas e ponto batido nos dias (ao aprovar, essas horas viram extras).

## O arquivo do atestado

- Só quem enviou, o ADMIN e o RH baixam. Todo download fica na auditoria.
- Aprovado como faltas, aparece também no **Comprovante** de cada falta do período, sem o botão Excluir.
- Recusado, continua no pedido. Cancelado, vai para a tabela `AnexoExcluido`.

## Saldo e avisos das férias

A regra fica em `backend/src/shared/regras/solicitacoes.ts`. O saldo é o que a pessoa terá no dia do início pedido, pela regra de `READMEferias.md`. Os avisos **não impedem** a aprovação:

- o pedido passa do saldo;
- faltam menos de 30 dias para o início (art. 135);
- parte dos dias passa do prazo para conceder e é paga em dobro (art. 137);
- o início já passou.

No estágio não há saldo, e só o último aviso se aplica.

## Auditoria

Criar, cancelar, aprovar e recusar ficam no `LogAuditoria`, com a entidade `Solicitacao`. As férias, as faltas e o afastamento criados, alterados ou retirados guardam de qual pedido vieram (`detalhes`: `origem` e `solicitacaoId`). O arquivo segue a auditoria dos anexos, inclusive o download (`BAIXAR`). Marcar como vista não é registrado.

## Limitações conhecidas

- O pedido não acompanha mudanças posteriores: se o RH alterar ou excluir o que foi lançado, vale o que está em "Férias e afastamentos" ou em "Faltas".
- O RH ainda pode lançar férias para si mesmo em "Férias e afastamentos". A auditoria mostra.
- O sistema não confere a parte de pelo menos 14 dias nem o início perto de feriado ou folga (art. 134).
- Período com o prazo já vencido hoje não entra no saldo nem nos avisos.
- O GESTOR não responde: o cadastro não diz quem é da equipe dele.
- Não há aviso por e-mail: a novidade só aparece ao abrir o sistema.
- Atestado de algumas horas fica fora: o RH usa o ajuste do banco de horas.
- Atestados seguidos não são somados na sugestão dos 15 dias.
- A falta com data futura, criada pela aprovação, só pode ser excluída, não editada, até o dia chegar.
- O afastamento não mostra o arquivo: ele fica em "Solicitações".
- O efeito nos vales segue o corte do fechamento, veja `READMEvales.md`.

## Testes

`backend/test/unit/solicitacoes.test.ts`, `backend/test/unit/atestados.test.ts`, `backend/test/unit/solicitacao.service.test.ts`, `backend/test/api/solicitacao.test.ts`, `backend/test/api/atestado.test.ts`, `frontend/test/solicitacaoForm.test.ts`, `frontend/test/atestadoForm.test.ts` e `frontend/test/paginas.test.ts`.
