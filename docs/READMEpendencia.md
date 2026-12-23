# Pendências

Última parte do passo 5 do roteiro (RF20). Uma lista do que vence ou já venceu entre os colaboradores ativos: exames, fim da experiência, prazo das férias e fim do estágio. Não grava nada: tudo é calculado a cada consulta, a partir dos cadastros de colaboradores, exames e ausências.

> **Status:** implementado, sem migração. As primeiras da lista aparecem na tela inicial (RF10, veja `READMEcalendario.md`); o aviso por e-mail fica para depois.

## Rota e permissões

| Rota | Perfis | Respostas |
|---|---|---|
| `GET /api/pendencias?dias=` | ADMIN, RH, GESTOR, FINANCEIRO | 200, 400 |

Sem token a resposta é `401`. O FUNCIONARIO recebe `403`: os vencimentos dele, inclusive o do próprio exame, saem em `GET /api/meu/pendencias` (`READMEfuncionario.md`).

- `dias` vai de 1 a 365, com padrão 60: até quantos dias à frente procurar. O que já venceu sempre aparece, se ainda estiver pendente.
- **Exames só saem para ADMIN e RH**, os mesmos perfis da tela de exames: o vencimento de um ASO é ligado à saúde (LGPD). GESTOR e FINANCEIRO recebem a lista sem eles.
- A lista vem ordenada pelo vencimento e depois pelo nome, sem paginação.

```json
{
  "colaboradorId": 3, "colaboradorNome": "Ana Souza", "tipo": "EXPERIENCIA",
  "descricao": "Fim da experiência (45 dias)", "vencimento": "2027-01-14",
  "situacao": "PROXIMO", "dias": 24
}
```

`situacao` é `VENCIDO` a partir do dia seguinte ao vencimento; `dias` é negativo quando já passou.

## Regras

A regra pura fica em `src/shared/regras/pendencias.ts` (`montarPendencias`); o repository só busca os dados, em três consultas.

| Tipo | Quando aparece | Vencimento |
|---|---|---|
| `EXAME` | O exame realizado mais recente vence dentro do prazo ou já venceu | `dataVencimento` dele |
| `EXPERIENCIA` | Só CLT. A próxima fase (45 ou 90 dias) que ainda não passou | Último dia da fase, contando a admissão |
| `FERIAS` | Só CLT. Período aquisitivo completo, com saldo e limite ainda não vencido | `iniciarAte` do período (ver `READMEferias.md`) |
| `ESTAGIO` | Contrato de estágio com `dataFim` no prazo, **mesmo vencido** | `dataFim` |

- Exames mais antigos não contam: um exame refeito substitui o anterior.
- Quem nunca fez um exame com vencimento não aparece em `EXAME`.
- Os dias de férias a começar já descontam as faltas injustificadas do período (`READMEfalta.md`); com mais de 32 faltas o direito se perde e o período sai da lista.
- Férias com o limite já passado saem da lista: já são devidas em dobro, e o RH resolve fora daqui.
- O fim do estágio vencido continua na lista até o contrato ser renovado ou o colaborador desativado.

## Tela

**Geral > Pendências**: tabela com colaborador, tipo, o que fazer, vencimento e situação ("vence em 5 dias", "venceu há 3 dias"). O prazo (30, 60 ou 90 dias) fica no endereço; o filtro de tipo só filtra o que já chegou. ADMIN e RH abrem o cadastro do colaborador pelo nome e são os únicos que veem a opção "Exame" no filtro.

## Limitações conhecidas

- Sem aviso por e-mail: só quem entra no sistema vê (RF10, RF20).
- A experiência considera sempre 45 + 45 dias: outro prazo combinado no contrato não é conhecido pelo sistema.
- Herda as limitações das férias: afastamentos longos não mudam o período (`READMEferias.md`).
- Exames pendentes (sem data de realização) não aparecem: a lista olha só vencimentos.

## Decisões

1. **Calculado, não gravado.** As datas vêm dos cadastros; uma tabela de pendências ficaria desatualizada a cada edição.
2. **Regra pura separada do SQL,** com testes sem banco (`test/unit/pendencias.test.ts`).
3. **Exames escondidos de GESTOR e FINANCEIRO no service,** não na rota, para os dois continuarem vendo o resto.
