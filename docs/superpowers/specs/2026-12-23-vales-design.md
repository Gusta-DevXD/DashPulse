# Vales: tipos, fechamento mensal e pagamento (RF33 a RF35, passo 8)

## Contexto

O sistema já sabe o horário de cada colaborador, os feriados, as férias, os afastamentos e as faltas: é o que falta para calcular um vale por dia trabalhado. A folha de pagamento continua com a contabilidade. Caminho aprovado pelo usuário em 23/12/2026.

## Caminhos considerados

- **Fechamento mensal (escolhido):** calcula, confere, fecha e marca como pago. Os valores fechados não mudam mais.
- **Só calcular:** menor, mas mudar o valor de um vale mudaria os meses antigos.
- **Só registrar o que foi pago:** a conta dos dias continuaria à mão.

## Decisões

- **O vale é pago adiantado.** As faltas são descontadas no fechamento seguinte.
- **Faltas contam por data de corte, não por mês.** Cada fechamento desconta as faltas desde o dia seguinte ao corte anterior até ontem. Se janeiro fecha em 28/12, uma falta em 30/12 entra no fechamento de fevereiro. No primeiro fechamento, contam desde o dia 1º do mês anterior ao do vale.
- **Toda falta desconta**, até a justificada, nos tipos marcados com "desconta faltas". Só conta falta em dia de trabalho e em que a pessoa tinha aquele tipo de vale. Se o valor mudou depois e o vale antigo já acabou, a falta sai do vale novo, uma vez só e pelo valor novo.
- **Quem acessa:** ADMIN, RH e FINANCEIRO cadastram tipos, definem quem recebe e veem os meses. Só ADMIN e FINANCEIRO fecham, reabrem e marcam pagamento. GESTOR e FUNCIONARIO não acessam. O FINANCEIRO vê a quantidade de faltas, nunca o motivo.
- **Auditoria (RF05):** toda criação, edição, exclusão, fechamento, reabertura e pagamento.

## Regra do cálculo

Função pura em `backend/src/shared/regras/vales.ts`, em centavos inteiros.

**Vale por dia:** `total = máx(0, (dias − faltas) × valor + ajuste)`

- `dias`: dias do mês com carga no horário, sem feriado, férias ou afastamento, dentro da vigência do vale, da admissão e do fim do estágio.
- `dias − faltas` nunca fica abaixo de zero, e a sobra não passa para o mês seguinte.
- Sem horário cadastrado, os dias são digitados. Não dá para fechar enquanto faltarem.

**Vale por mês:** valor cheio, mesmo com vigência parcial; as faltas não descontam. Se o valor mudou no meio do mês, vale o último.

**Ajuste:** em reais, para mais ou para menos, com motivo obrigatório.

Exemplo, janeiro/2027 (20 dias úteis, feriado em 01/01), R$ 11,00 por dia: com 2 faltas, 18 × 11,00 = 198,00; com férias de 04 a 15/01, 10 × 11,00 = 110,00.

## Banco

- `TipoVale`: nome (único), base (`DIARIO` ou `MENSAL`), valorPadrao, descontaFaltas, ativo.
- `ValeColaborador`: colaborador, tipo, valor, inicio, fim?. O mesmo tipo não pode se sobrepor para a mesma pessoa. Para mudar o valor: encerrar e criar outro.
- `FechamentoVale`: mes (único), faltasDe, faltasAte, fechadoPor, fechadoEm.
- `ItemVale`: fechamento, colaborador, tipo, nome do tipo, base, valor, dias, faltas, ajuste, motivo, total, pagoEm?. Guarda cópias dos valores: é o histórico.

Migração só com tabelas novas. Tipo ou vale já usado num fechamento não é excluído: é inativado ou encerrado.

## API

| Rota | O que faz |
|---|---|
| `/api/tipos-vale` | CRUD dos tipos |
| `/api/vales?colaboradorId=` | CRUD dos vales de um colaborador |
| `GET /api/fechamentos-vale?mes=` | A prévia, ou o mês fechado |
| `POST /api/fechamentos-vale` | Fecha, com os ajustes e os dias digitados |
| `DELETE /api/fechamentos-vale/:id` | Reabre |
| `PATCH /api/fechamentos-vale/:id/pagamento` | Marca ou desmarca itens como pagos |
| `GET /api/fechamentos-vale/historico?colaboradorId=` | Histórico de um colaborador |

- A API recalcula ao fechar. Se o total for diferente do que a tela mostrou, responde 409 e a pessoa confere de novo.
- Só fecha até o mês seguinte ao atual, e nunca um mês anterior ao último fechado.
- Só reabre o último mês fechado, e sem nenhum item pago.
- Colaborador inativo não entra na prévia.

## Telas

- **Vales** (menu novo "Benefícios"): escolhe o mês, mostra a prévia ou o fechado, com ajustes, total, fechar, reabrir, marcar pago e baixar CSV.
- **Tipos de vale:** lista e formulário.
- **Colaborador:** bloco "Vales", com os vigentes e o histórico.
- **Vales do colaborador** (`/colaboradores/:id/vales`): o mesmo bloco numa tela própria, para o FINANCEIRO, que não abre o cadastro.
- **CSV** do mês fechado, feito no navegador, com nome, CPF, tipo, dias, faltas, valor, ajuste, total e data de pagamento. Textos que o Excel leria como fórmula são neutralizados.

Os ajustes ficam só na tela até fechar: sair da página os descarta, com aviso.

## Fora desta entrega

- Desconto do vale-transporte no salário (até 6%): é da folha.
- Afastamento lançado depois do fechamento: corrige-se com ajuste no mês seguinte.
- Falta lançada depois do fechamento com data anterior ao corte: não é descontada sozinha; corrige-se com ajuste no mês seguinte.
- Recarga em operadora de cartão, funcionário vendo os próprios vales (RF42), vales no dashboard e no calendário.

## Etapas (branch `feat/vales`)

- **Par A:** este documento e o roteiro; tabelas e migração.
- **Par B:** regra do cálculo; API de tipos e de vales do colaborador.
- **Par C:** API do fechamento; telas de tipos e do colaborador.
- **Par D:** tela do mês e CSV; teste no Edge com os 5 perfis, documentação, migração no Supabase de teste antes do merge e PR.

## Verificação

- Regra: mês com feriado, férias que atravessam o mês, admissão no meio, corte das faltas, mais faltas que dias, sem horário.
- Rotas: os 5 perfis, sobreposição, dois fechamentos do mesmo mês ao mesmo tempo, reabertura com item pago, auditoria.
- Frontend: lint, testes e build.
