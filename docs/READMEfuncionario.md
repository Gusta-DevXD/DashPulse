# Acesso do funcionário

Cada pessoa vê os próprios dados, sem alterar nada (RF42). O porquê de cada escolha está na [especificação](superpowers/specs/2026-12-23-acesso-funcionario-design.md).

> **Status:** implementado, sem migração.

## Como liberar o acesso

1. Cadastre o colaborador.
2. Em **Administração > Usuários** (só ADMIN), convide a pessoa com o perfil Funcionário e escolha o cadastro dela em "Colaborador".
3. Ela define a senha pelo link do e-mail.

Sem essa ligação, as telas avisam que o usuário não está ligado a um colaborador.

## Rotas e permissões

| Rota | Quem | Respostas |
|---|---|---|
| `GET /api/meu/dados` | qualquer logado | 200, 404 |
| `GET /api/meu/pendencias?dias=` | qualquer logado | 200, 400, 404 |

Sem token a resposta é `401`; `404` é usuário sem colaborador. Nenhuma rota recebe `colaboradorId`: a API parte sempre do usuário logado, e um id mandado na URL é ignorado.

## O que a pessoa vê

- **Cadastro:** nome, cargo, admissão, contrato, fim do estágio e salário (ou bolsa). Sem CPF, e-mail e telefone.
- **Saldo de férias:** só CLT ativo, e só os períodos com saldo e prazo aberto. O período em andamento aparece como ainda não liberado.
- **Férias registradas:** todas, inclusive as marcadas para frente.
- **Faltas:** data, se é justificada e o motivo escrito pelo RH.
- **Vales:** só de meses fechados, com o total e a data do pagamento.
- **Pendências:** a mesma regra das pendências da equipe (`READMEpendencia.md`), com `dias` de 1 a 365 e padrão 60. Inclui o vencimento do próprio exame. Colaborador inativo recebe a lista vazia.

## Telas

- **Minha conta > Meus dados** (todos os perfis): cadastro, férias, faltas e vales.
- **Início** (só Funcionário): "Minhas pendências" dos próximos 30 dias, com o link para "Meus dados".

## Limitações conhecidas

- Desativar o colaborador bloqueia o login dele. Reativar não devolve o acesso: o ADMIN ativa o usuário em **Usuários**.
- O motivo da falta é o texto que o RH escreveu: uma anotação interna também aparece.
- O saldo de férias vem do que o RH registrou. Período com o prazo vencido não aparece.
- "Meus dados" é só para consulta. O pedido de férias e o envio de atestado ficam em "Minhas solicitações" (`READMEsolicitacao.md`).
- Afastamentos, anexos e resultados de exames não aparecem.

## Testes

`backend/test/unit/meu.service.test.ts`, `backend/test/api/meu.test.ts`, `frontend/test/meusDados.test.ts` e `frontend/test/paginas.test.ts`.
