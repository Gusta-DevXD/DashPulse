# Últimas alterações na tela inicial (RF11, passo 8)

## Contexto

O RF11 pede "últimas alterações e demandas próximas". As demandas próximas já estão no Início ("Próximos 7 dias"). As últimas alterações ficaram de fora do dashboard porque pedem uma rota nova e a tradução da auditoria.

A `LogAuditoria` já guarda quem fez, o quê e quando, mas só o histórico de cargos mostra uma parte disso.

## Objetivo

Ao entrar, ADMIN e RH veem o que mudou por último no sistema, quem mudou e quando, sem abrir módulo por módulo.

## Caminhos considerados

- **Rota só de leitura sobre a `LogAuditoria` (escolhido):** sem migração, e o que já foi gravado aparece.
- Tabela própria de alterações: repetiria os dados, pediria migração e começaria vazia.
- Montar no navegador com as rotas que existem: várias chamadas, e as exclusões não apareceriam.

## Regras

- **Quem vê:** ADMIN e RH. Alterações de usuários, só ADMIN. As próprias alterações também aparecem.
- **Quantas:** as 8 mais recentes que o perfil pode ver, sem limite de dias.
- **O que mostra:** quem (e-mail), o quê, de quem e quando. Nunca o valor alterado, o motivo nem o nome do arquivo.
- **Entra:** colaboradores, cargos, férias e afastamentos, faltas, exames, anexos, reuniões, feriados, horários, ajustes do banco de horas, tipos de vale, vales, fechamento dos vales, usuários e respostas às solicitações.
- **Fica fora:** acessos, senhas, códigos, convites, downloads, marcações de ponto, e pedido ou cancelamento feito pelo funcionário.
- **Lista do que pode, não do que não pode:** uma entidade ou ação nova só aparece quando for incluída na regra.
- **Uma operação, uma linha.** São da mesma operação os registros com o mesmo autor e o mesmo `criadoEm`: o banco grava em todos a hora do início da transação. Vale o registro principal:
  - aprovar férias ou atestado: a resposta, sem as linhas do lançamento;
  - excluir falta ou exame com anexos: a falta ou o exame;
  - desativar colaborador com login: o colaborador;
  - importar: "40 colaboradores importados".
- **A operação inteira sai quando é pedido ou cancelamento do funcionário.** O envio de atestado grava também um `Anexo`; olhando linha por linha, ele apareceria como "Anexo enviado". Por isso o agrupamento vem antes do filtro.
- **Nome do registro:** o atual. Se o registro foi excluído, o guardado na auditoria da exclusão, lido só no servidor. Se não houver, a linha sai sem o nome. Colaborador e usuário nunca são excluídos, só desativados, então o nome deles vem sempre do cadastro.

## API

`GET /api/alteracoes`, só ADMIN e RH, sem parâmetros. Respostas: 200, 401, 403.

Cada item:

| Campo | Conteúdo |
|---|---|
| `quando` | data e hora |
| `autor` | e-mail de quem fez |
| `entidade`, `acao` | ex.: `Falta`, `EXCLUIR` |
| `tipo` | só em ausência (férias ou afastamento) e solicitação (férias ou atestado); senão, `null` |
| `nome` | do colaborador ou do registro; `null` se não houver |
| `colaboradorId` | para o link; `null` se não for de um colaborador |
| `quantidade` | 1; na importação, quantas pessoas |

`detalhes` não sai do servidor. A consulta é leitura e não é auditada (RF05).

## Tela

Bloco próprio no Início, entre "Próximos 7 dias" e o calendário.

```text
Últimas alterações
┌──────────────────────────────────────────────┐
│ Férias de Maria Souza aprovadas              │
│ 29/12/2026 14:10 · rh@empresa.com            │
├──────────────────────────────────────────────┤
│ Cadastro de João Lima alterado               │
│ 29/12/2026 11:32 · admin@empresa.com         │
├──────────────────────────────────────────────┤
│ 40 colaboradores importados                  │
│ 28/12/2026 17:05 · rh@empresa.com            │
└──────────────────────────────────────────────┘
```

- O nome do colaborador leva ao cadastro, como em "Precisa de atenção".
- Duas linhas por item, em vez de colunas, para caber em 360 px.
- Carrega e falha sozinho, com "Tentar novamente". Vazio: "Nenhuma alteração registrada."
- Para GESTOR, FINANCEIRO e FUNCIONARIO o bloco não existe e a rota não é chamada.

Textos (concordam com o gênero de cada assunto):

| Assunto | Exemplo |
|---|---|
| Colaborador | Cadastro de João Lima criado, alterado, desativado, reativado |
| Ausência | Férias de Maria Souza lançadas; Afastamento de Maria Souza excluído |
| Falta, exame, anexo | Falta de Ana Reis excluída; Exame de Ana Reis lançado; Anexo de Ana Reis enviado |
| Solicitação | Férias de Maria Souza aprovadas; Atestado de Ana Reis recusado |
| Ajuste de horas, vale | Ajuste de horas de João Lima lançado; Vale de João Lima alterado |
| Cargo, reunião, feriado, horário, tipo de vale | Cargo Analista alterado; Reunião "Metas" marcada |
| Fechamento dos vales | Vales de 12/2026 fechados, reabertos; Pagamento dos vales de 12/2026 alterado |
| Usuário (só ADMIN) | Usuário ana@empresa.com criado, alterado, ativado, desativado |

## Limitações

- Salvar sem mudar nada também é auditado e aparece como "alterado".
- Mudança de salário aparece como "Cadastro alterado", sem dizer que foi o salário.
- A lista é buscada ao abrir a tela e não se atualiza sozinha.
- `LogAuditoria` só tem índice no `id`. A consulta lê do registro mais novo para o mais antigo, só os assuntos da lista, e para em 2.000: cabem 8 importações cheias, de 200 pessoas cada. Medido num banco local, com a mediana de 15 consultas: 22 ms com 100 mil registros e 36 ms com 500 mil. Ficou abaixo do limite combinado de 100 ms, então não há índice novo nem migração.

## Fora desta entrega

Tela com a lista completa, filtros, paginação, exportação, o que mudou em cada campo, versão para GESTOR e FINANCEIRO, aviso por e-mail (RF10) e gráficos (RF09).
