# Vales

Tipos de vale, quem recebe cada um, o fechamento mensal e o pagamento (RF33 a RF35). O porquê de cada escolha está na [especificação](superpowers/specs/2026-12-23-vales-design.md).

> **Status:** implementado. Migração `20261223T1448_vales`, que cria `TipoVale`, `ValeColaborador`, `FechamentoVale` e `ItemVale`.

A folha de pagamento continua com a contabilidade: o desconto do vale-transporte no salário não é feito aqui.

## Como usar no mês

1. **Tipos de vale** (uma vez): o nome, se o valor é por dia ou por mês e se as faltas descontam.
2. **Vales do colaborador:** no cadastro dele, quem recebe o quê, desde quando e quanto.
3. **Vales:** escolha o mês, confira a prévia, lance os ajustes e **feche**.
4. Depois de pagar, **marque como pago**. A planilha (CSV) do mês fechado serve para conferência e pagamento.

O vale é pago adiantado: as faltas são descontadas no fechamento seguinte.

## Rotas e permissões

| Rota | Quem | Respostas |
|---|---|---|
| `GET /api/tipos-vale`, `GET /:id` | ADMIN, RH, FINANCEIRO | 200, 404 |
| `POST /api/tipos-vale`, `PUT /:id`, `DELETE /:id` | ADMIN, RH, FINANCEIRO | 201/200, 400, 404, 409 |
| `GET /api/vales?colaboradorId=` | ADMIN, RH, FINANCEIRO | 200, 400 |
| `POST /api/vales`, `PUT /:id`, `DELETE /:id` | ADMIN, RH, FINANCEIRO | 201/200, 400, 404, 409 |
| `GET /api/fechamentos-vale?mes=AAAA-MM` | ADMIN, RH, FINANCEIRO | 200, 400 |
| `GET /api/fechamentos-vale/historico?colaboradorId=` | ADMIN, RH, FINANCEIRO | 200, 400 |
| `POST /api/fechamentos-vale` | ADMIN, FINANCEIRO | 201, 400, 409 |
| `DELETE /api/fechamentos-vale/:id` (reabrir) | ADMIN, FINANCEIRO | 200, 404, 409 |
| `PATCH /api/fechamentos-vale/:id/pagamento` | ADMIN, FINANCEIRO | 200, 400, 404 |

Sem token a resposta é `401`; GESTOR e FUNCIONARIO recebem `403`. O FINANCEIRO vê a quantidade de faltas, nunca o motivo.

```bash
# Fecha janeiro: um item por vale da prévia, com o total que ela mostrou
curl -X POST http://localhost:3333/api/fechamentos-vale \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"mes":"2027-01","itens":[{"valeId":1,"total":209},{"valeId":2,"total":192.5,"ajuste":-5.5,"ajusteMotivo":"Pago a mais"},{"valeId":3,"total":198,"dias":18}]}'

# Marca itens como pagos; "pagoEm": null desfaz
curl -X PATCH http://localhost:3333/api/fechamentos-vale/1/pagamento \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"itens":[1,2],"pagoEm":"2027-01-05"}'
```

## Regra do cálculo

Em `backend/src/shared/regras/vales.ts`, em centavos inteiros.

- **Por dia:** `máx(0, (dias − faltas) × valor + ajuste)`. Os dias são os do mês com carga no horário, sem feriado, férias ou afastamento, dentro da vigência, da admissão e do fim do estágio. Sem horário cadastrado, os dias são digitados no fechamento.
- **Por mês:** o valor cheio, mesmo com vigência parcial; faltas não descontam. Se o valor mudou no meio do mês, vale o último.
- **Faltas:** contam por data de corte, não por mês. Cada fechamento desconta desde o dia seguinte ao corte anterior até ontem; no primeiro, desde o dia 1º do mês anterior ao do vale. Toda falta desconta, até a justificada, nos tipos marcados.
- **Ajuste:** para mais ou para menos, com motivo obrigatório.

## Regras de cadastro e fechamento

- Ninguém cria, edita ou exclui os próprios vales, nem lança dias ou ajuste neles ao fechar o mês (`409`). Fechar o mês com o valor calculado e marcar o pagamento continuam liberados. A regra usa o usuário ligado ao colaborador.
- O mesmo tipo não se sobrepõe para a mesma pessoa. Para mudar o valor, encerre o vale (data de fim) e crie outro.
- Vale que já entrou num mês fechado só muda a data de fim, e não é excluído.
- Tipo em uso não é excluído nem troca entre "por dia" e "por mês": desative. Desativado, não entra em vales novos, mas quem já recebe continua até o vale ser encerrado.
- O mês fechado guarda cópias dos valores: mudar o cadastro depois não muda o que foi fechado.
- A API recalcula ao fechar. Se algo mudou desde que a tela abriu, responde `409` e a tela busca de novo, mantendo o que foi digitado.
- Fecha até o mês que vem, e nunca um mês anterior ao último fechado.
- Só o último mês fechado é reaberto, e sem nenhum item pago.
- Colaborador inativo não entra na prévia.

## Auditoria (RF05)

`TipoVale` e `ValeColaborador`: criar, editar e excluir. `FechamentoVale`: `CRIAR` (o mês), `EDITAR` (pagamento, com a data anterior de cada item) e `EXCLUIR` (reabertura, com o fechamento e os itens apagados).

## Telas

- **Vales** (menu Benefícios): a prévia ou o mês fechado, com fechar, reabrir, marcar pagamento e baixar o CSV. O RH só consulta.
- **Tipos de vale:** lista e formulário.
- **Vales do colaborador:** no cadastro (ADMIN e RH) e em `/colaboradores/:id/vales`, para o FINANCEIRO, que não abre o cadastro.

Os ajustes e os dias digitados ficam só na tela até fechar. Ela pergunta antes de descartar ao trocar de mês, clicar no menu, recarregar ou fechar a aba.

O CSV usa `;` e vírgula decimal, para o Excel em português. Textos que virariam fórmula ganham um apóstrofo na frente, que aparece na planilha.

## Limitações conhecidas

- **Lançamento atrasado:** uma falta registrada depois do fechamento, com data anterior ao corte, não é descontada sozinha; um afastamento também não. Vale também para o atestado aprovado depois do corte. Corrija com ajuste no mês seguinte.
- O botão **voltar** do navegador e o **Sair** não passam pela pergunta de descarte.
- O pedido de fechamento vai até 100 KB: cabem cerca de 3 mil itens sem ajuste, e menos com motivos longos.
- Sem recarga em operadora de cartão e sem vales no dashboard ou no calendário. O funcionário vê os próprios vales de mês fechado em "Meus dados" (`READMEfuncionario.md`).

## Testes

`backend/test/unit/vales.test.ts`, `backend/test/api/vale.test.ts`, `backend/test/api/fechamento-vale.test.ts`, `frontend/test/valeForm.test.ts` e `frontend/test/fechamento.test.ts`.
