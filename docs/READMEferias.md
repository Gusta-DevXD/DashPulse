# Férias e afastamentos

Segunda parte do passo 5 do roteiro (RF17). Registra os períodos em que cada colaborador está fora do trabalho e calcula o prazo das férias de cada período aquisitivo. Quem criou, editou ou excluiu fica registrado (RF05).

> **Status:** implementado. Migração `20261221T1617_ausencias`, que cria a tabela `Ausencia`. O aviso de férias perto da dobra está na tela de pendências (`READMEpendencia.md`), e o calendário do RF17 está em `READMEcalendario.md`.

## Rotas e permissões

| Rota | Perfis | Respostas |
|---|---|---|
| `GET /api/ausencias?colaboradorId=&tipo=` | ADMIN, RH, GESTOR | 200, 400 |
| `GET /api/ausencias/:id` | ADMIN, RH, GESTOR | 200, 400, 404 |
| `POST /api/ausencias` | ADMIN, RH | 201, 400, 409 |
| `PUT /api/ausencias/:id` | ADMIN, RH | 200, 400, 404, 409 |
| `DELETE /api/ausencias/:id` | ADMIN, RH | 200, 400, 404 |

Sem token a resposta é `401`. FINANCEIRO e FUNCIONARIO recebem `403` em tudo.

- O GESTOR consulta para planejar a equipe, mas recebe as ausências **sem o `motivo`**, que pode ser de saúde (LGPD).
- `colaboradorId` e `tipo` (`FERIAS` ou `AFASTAMENTO`) são opcionais. A lista vem do início mais recente para o mais antigo, sem paginação.
- A resposta traz `colaboradorNome` e `dias`, contados com o primeiro e o último dia.

## Campos

| Campo | Regra |
|---|---|
| `colaboradorId` | Obrigatório, de um colaborador existente (ativo ou não) |
| `tipo` | `FERIAS` ou `AFASTAMENTO` |
| `inicio` | `AAAA-MM-DD`, a partir da admissão e até um ano à frente de hoje |
| `fim` | `AAAA-MM-DD`, o último dia fora do trabalho. Igual ao início numa ausência de um dia. Sem teto: um afastamento pelo INSS pode ser longo |
| `motivo` | Opcional, até 500 caracteres. A tela pede para não registrar diagnóstico nem CID |

```json
{ "colaboradorId": 3, "tipo": "FERIAS", "inicio": "2026-07-01", "fim": "2026-07-30" }
```

O `PUT` substitui a ausência inteira: sem `motivo`, o motivo atual é apagado.

### Recusas que dependem do banco

| Situação | Resposta |
|---|---|
| Colaborador não existe | `400 COLABORADOR_INVALIDO` |
| Início antes da admissão | `400 ANTES_DA_ADMISSAO` |
| Datas que cruzam outra ausência do mesmo colaborador, de qualquer tipo | `409 AUSENCIA_SOBREPOSTA` |
| Há uma falta do colaborador dentro do período (veja `READMEfalta.md`) | `409 FALTA_NO_PERIODO` |

Períodos encostados (um termina no dia 10 e o outro começa no dia 11) são aceitos. Na edição, a própria ausência não conta. A conferência e a gravação acontecem numa transação que trava o colaborador: dois cadastros ao mesmo tempo para a mesma pessoa esperam um pelo outro, e o segundo vê o primeiro.

## Período de férias

A regra fica em `src/shared/regras/ferias.ts` (`periodosDeFerias`), com as contas de data em `src/shared/regras/datas.ts`:

```text
para cada aniversário da admissão já alcançado:
  aquisitivo  = 12 meses a partir dele
  limite      = último dia dos 12 meses seguintes (período concessivo)
contar as faltas injustificadas dentro do aquisitivo: o direito cai de 30 para 24, 18, 12 ou 0 (art. 130)
descontar as férias registradas, em ordem de início, do período mais antigo com saldo
iniciarAte  = limite - dias restantes + 1   (dias restantes parte do direito, não de 30)
```

`iniciarAte` é o último dia para começar o que falta sem passar do limite: os dias de férias depois dele são pagos em dobro (CLT, art. 137). É essa data que a tela de pendências usa.

Exemplo: admissão em 10/01/2025, sem férias. O primeiro aquisitivo vai até 09/01/2026, o limite é 09/01/2027, e as férias precisam começar até 11/12/2026.

- Férias maiores que o saldo de um período continuam no seguinte.
- Afastamentos não descontam férias.
- Faltas injustificadas dentro do aquisitivo reduzem o direito do período.
- 29/02 mais um ano vira 01/03.

## Telas

**Recursos humanos > Férias e afastamentos**: lista com filtro de tipo (que fica no endereço). ADMIN e RH cadastram, editam e excluem com confirmação. O GESTOR vê a lista sem a coluna de motivo e sem links. O formulário oferece os colaboradores ativos; na edição, o colaborador desativado de uma ausência antiga continua na lista.

As férias também podem vir de um pedido aprovado (`READMEsolicitacao.md`), com as mesmas recusas.

## Limitações conhecidas

- **Só as faltas lançadas** reduzem as férias (art. 130, `READMEfalta.md`). Se o RH registrou mais dias de férias que o novo direito, o excesso desconta do período seguinte, sem aviso.
- **Afastamentos não suspendem nem zeram o período aquisitivo** (art. 133, como mais de 6 meses de auxílio-doença): quem cuida desses casos é o RH.
- **Fracionamento:** no lançamento pelo RH, a API não confere os mínimos de 14 dias para uma das partes e 5 para as outras (art. 134). O pedido do funcionário confere só o de 5.
- **Estagiário:** o recesso pode ser registrado como `FERIAS`, mas a regra do período concessivo é da CLT e a tela de pendências considera só CLT.
- O formulário carrega no máximo 100 colaboradores ativos, e a lista não é paginada.
- O saldo não aparece nesta tela: cada pessoa vê o seu em "Meus dados", e o RH vê o de quem pediu férias em "Solicitações".

## Decisões

1. **Uma tabela para férias e afastamentos.** Os dois tiram a pessoa do trabalho e não podem se sobrepor. Só as férias contam para o período aquisitivo.
2. **Sobreposição conferida na transação, com o colaborador travado,** em vez de uma restrição do banco que o Prisma não descreve.
3. **O motivo fica escondido do GESTOR.** Para planejar a equipe, basta saber quem está fora e quando.
4. **Excluir apaga a linha.** A auditoria guarda a ausência como estava (`{ anterior }`).
