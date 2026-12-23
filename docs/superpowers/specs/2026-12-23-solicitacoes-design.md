# Solicitações do funcionário: férias (RF43, passo 8)

## Contexto

O funcionário já vê os próprios dados (RF42), mas não pede nada pelo sistema: as férias só existem quando o RH lança. Os funcionários da empresa vão usar o sistema (confirmado em 23/12/2026). Caminho aprovado pelo usuário em 23/12/2026.

## Objetivo

A pessoa pede férias, o ADMIN ou o RH responde, e a aprovação já lança as férias. Cada lado fica sabendo pela tela inicial.

## Caminhos considerados

- **Tabela própria de solicitações (escolhido):** o pedido só vira férias na aprovação. Calendário, saldo e vales continuam iguais.
- Férias com status "pendente": cada consulta de férias teria que ignorar as pendentes, e um esquecimento contaria férias não aprovadas.
- Só um recado ao RH: menor, mas o RH digitaria tudo de novo.

## Regras

```
ABERTA ──> APROVADA   lança as férias na mesma transação
       ──> RECUSADA   com motivo
       ──> CANCELADA  pela própria pessoa
```

- **Quem pede:** qualquer perfil ligado a um colaborador ativo. O colaborador sai do login, nunca da requisição.
- **Quem responde:** ADMIN e RH, os mesmos que lançam férias. O GESTOR fica de fora porque o cadastro não diz quem é da equipe dele. Ninguém responde ao próprio pedido.
- **Barra o pedido:** início antes de hoje ou a mais de um ano, menos de 5 dias (só CLT, art. 134), antes da admissão, ou datas com férias, afastamento, falta ou outro pedido aberto.
- **Só avisa quem responde:** pedido acima do saldo, menos de 30 dias até o início (art. 135), dias depois do prazo para conceder, pagos em dobro (art. 137), ou início que já passou. A decisão é do RH.
- **Saldo:** o que a pessoa terá no dia do início, pela regra de `ferias.ts`. Estágio não tem saldo.
- **Na aprovação** as datas são conferidas de novo. Se algo foi lançado no meio do caminho, responde 409 e o pedido continua aberto.
- **Colaborador desativado:** o pedido aberto só pode ser recusado.
- **Auditoria:** criar, cancelar, aprovar e recusar. As férias criadas guardam de qual solicitação vieram.

## Banco

`Solicitacao`: colaborador, inicio, fim, observacao, status, criadaEm, respondidaPor, respondidaEm, motivoRecusa, vistaEm. Migração só com a tabela nova.

A observação é texto livre e só ADMIN, RH e a própria pessoa leem.

## API

| Rota | Quem | O que faz |
|---|---|---|
| `GET /api/solicitacoes/minhas` | todos | As próprias; `nova` marca a resposta ainda não vista |
| `POST /api/solicitacoes` | todos | Pede férias: `inicio`, `fim`, `observacao` |
| `PATCH /api/solicitacoes/:id/cancelamento` | quem pediu | Cancela, enquanto está aberta |
| `PATCH /api/solicitacoes/minhas/vistas` | todos | Marca as próprias respostas como vistas |
| `GET /api/solicitacoes?status=` | ADMIN, RH | As da equipe, com saldo e avisos nas abertas |
| `PATCH /api/solicitacoes/:id/resposta` | ADMIN, RH | `{ aprovada: true }` ou `{ aprovada: false, motivo }` |

## Telas (entrega B)

- **Minhas solicitações**, para todos os perfis: pedir, acompanhar e cancelar.
- **Solicitações**, para ADMIN e RH: a lista, com saldo e avisos, e as respostas.
- **Tela inicial:** a resposta nova para quem pediu e, para ADMIN e RH, quantas faltam responder.

## Limitações

- O pedido não acompanha mudanças feitas depois: se o RH alterar ou excluir as férias aprovadas, vale o que está em "Férias e afastamentos".
- O RH continua podendo lançar férias para si mesmo em "Férias e afastamentos". A auditoria mostra.
- O sistema não confere a parte de pelo menos 14 dias nem o início perto de feriado ou folga (art. 134).

## Fora desta entrega

- **Envio de atestado:** o próximo PR, com regras próprias por ser dado de saúde.
- **Correção de ponto:** junto com a importação do relógio, no final do projeto.
- **Aviso por e-mail:** junto com a hospedagem definitiva.
