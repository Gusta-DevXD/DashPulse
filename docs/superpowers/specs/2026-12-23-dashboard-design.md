# Dashboard na tela inicial (RF07, RF08, RF10 e parte do RF11, passo 8)

## Contexto

Segundo item do passo 8, depois do histórico de cargos. Hoje a tela inicial mostra só o calendário e "Sua conta"; para saber se algo venceu, é preciso abrir Pendências.

## Objetivo

Ao entrar, a pessoa vê em poucos segundos o que precisa de atenção e chega lá com um clique.

## Caminhos considerados

- **Compor no frontend as APIs que já existem (escolhido):** `/pendencias?dias=30`, `/calendario?mes=`, `/colaboradores?ativo=true&porPagina=1` (só o total) e `/banco-horas/meu`. Sem rota nova nem migração, e as permissões continuam num lugar só.
- `GET /api/painel` com tudo: repetiria consultas e regras de perfil. Vale a pena se a tela ficar lenta.

## Tela

De cima para baixo: cartões, "Precisa de atenção", "Próximos 7 dias" e o calendário do mês.

| Perfil | Cartões | Precisa de atenção |
|---|---|---|
| ADMIN, RH | Vencidas, Vencem em 30 dias, Fora hoje, Colaboradores ativos | sim, com exames |
| GESTOR | Vencidas, Vencem em 30 dias, Fora hoje, Reuniões em 7 dias | sim, sem exames |
| FINANCEIRO | Vencidas, Vencem em 30 dias, Fora hoje, Colaboradores ativos | sim, sem exames |
| FUNCIONARIO | Meu banco de horas, De férias hoje, Reuniões em 7 dias | não |

O cartão leva à tela do assunto; se o perfil não abre a tela, é só informativo.

## Regras

- **Fora hoje:** férias e afastamentos que incluem hoje. Falta não conta. É uma contagem simples: a API já impede duas ausências da mesma pessoa no mesmo dia.
- **Precisa de atenção:** até 5 itens, os vencidos primeiro.
- **Próximos 7 dias:** de hoje a hoje + 6; reuniões, feriados e ausências que começam no período. Se passar do mês, busca também o seguinte. Exames ficam só em "Precisa de atenção".
- Cada bloco carrega e falha sozinho.
- Sem pendências: "Nada vencido nem a vencer nos próximos 30 dias."
- Funcionário sem colaborador ligado ou sem banco de horas iniciado: o cartão diz isso, em vez de mostrar zero.
- Vencidas usa a cor de erro só acima de zero, sempre com o texto.
- O cartão "Sua conta" sai; e-mail e perfil vão para o subtítulo.

## Fora desta entrega

- Gráficos (RF09): despesas e pagamentos não existem no sistema.
- "Últimas alterações" (RF11): pede rota nova e a tradução da auditoria.
- Notificação por e-mail.
