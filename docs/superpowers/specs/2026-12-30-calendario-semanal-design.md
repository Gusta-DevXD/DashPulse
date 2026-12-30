# Visão semanal do calendário (RF39)

## Contexto

O RF39 pede as visões mensal, semanal e diária. Hoje só existe a mensal. Nela, a grade corta depois de 3 itens por dia e, no celular, a lista do mês fica longa.

## Objetivo

Ver tudo o que está marcado numa semana, sem abrir dia por dia.

## Caminhos considerados

- **Mesma grade, com uma semana só e sem corte (escolhido):** reaproveita a tabela, o detalhe do dia e a lista do celular.
- Agenda com grade de horas: só as reuniões têm hora; férias, exames e feriados são do dia inteiro.
- Visão diária separada: repetiria o que já existe. No computador, clicar no dia abre o detalhe; no celular, a lista já vem dia a dia.

## Regras

- **Visões:** Mês e Semana. O Início abre no mês. O dia é atendido pelo detalhe.
- **Semana:** de domingo a sábado, como a grade do mês.
- **Endereço:** `?semana=2026-12-27`. Qualquer dia vale e leva ao domingo da semana dele. Data inválida ou fora de 2000 a 2099 abre o mês. Trocar de visão ou de período substitui o endereço, como o mês já faz.
- **Itens:** todos os do dia, sem "+2". O texto quebra linha em vez de ser cortado.
- **Troca de visão:**
  - do mês para a semana: a do dia escolhido; sem escolha, a de hoje, se for o mês atual, ou a do dia 1;
  - da semana para o mês: o do dia escolhido; sem escolha, o do domingo.
- **Dia escolhido:** continua o mesmo ao trocar de visão. Num período sem escolha, começa em hoje, se hoje estiver nele.
- **Dados:** a API não muda. A tela busca o mês, ou os dois meses quando a semana passa de um para o outro. Férias que atravessam a virada aparecem uma vez só. Cada perfil continua vendo só o que já vê.
- **Falha:** se um dos dois meses falhar, a semana inteira mostra o erro com "Tentar novamente", para não parecer vazia.

## Tela

```text
Calendário · 27 de dezembro a 2 de janeiro     [ Mês | Semana ]
                                 ‹  [ Esta semana ]  ›
┌────────┬────────┬────────┬────────┬────────┬────────┬────────┐
│  Dom   │  Seg   │  Ter   │  Qua   │  Qui   │  Sex   │  Sáb   │
├────────┼────────┼────────┼────────┼────────┼────────┼────────┤
│   27   │   28   │   29   │  (30)  │   31   │   1    │   2    │
│        │ 09:00  │        │ Férias │ Férias │ Ano    │        │
│        │ Metas  │        │ Maria  │ Maria  │ Novo   │        │
└────────┴────────┴────────┴────────┴────────┴────────┴────────┘
┌──────────────────────────────────────────────────────────────┐
│ Quarta-feira, 30 de dezembro                                 │
│ Férias: Maria · De 28/12/2026 a 06/01/2027                   │
└──────────────────────────────────────────────────────────────┘
```

- **Mês e Semana** são dois botões; o escolhido é marcado também para o leitor de tela (`aria-pressed`).
- Na semana, o campo de mês dá lugar a "Semana anterior", "Esta semana" e "Semana seguinte".
- **Área estreita:** lista só dos dias com algo marcado, como no mês. Vazia: "Nada marcado nesta semana."
- A grade da semana pede mais largura que a do mês, porque o texto aparece inteiro. Abaixo de 768 px de calendário, vira lista.

## Limitações

- Não há visão diária separada nem grade de horas.
- A visão não fica guardada: ao entrar de novo, abre o mês.

## Fora desta entrega

Pagamentos e contas no calendário (dependem de módulos fora do plano), lembretes (RF40), filtro por tipo e exportação.
