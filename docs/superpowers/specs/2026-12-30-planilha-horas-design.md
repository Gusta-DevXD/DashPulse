# Planilha mensal de horas em .xlsx (RF29)

## Contexto

A folha de pagamento fica com a contabilidade, e o sistema exporta as horas (RF29). O espelho de ponto já calcula cada dia e os totais do mês, mas só aparece na tela, uma pessoa por vez. Falta um arquivo do mês para enviar.

## Objetivo

Baixar as horas de um mês em .xlsx, de um colaborador ou de todos, com os mesmos números do espelho.

## Caminhos considerados

- **Gerar no navegador, com a biblioteca `write-excel-file` (escolhido):** segue o padrão do CSV dos vales. A biblioteca só carrega no clique. A API entrega os dados do mês.
- Gerar na API: permitiria auditar o download, mas põe a montagem do arquivo no servidor.
- Montar o .xlsx à mão: evita a dependência, mas o projeto passaria a manter o formato do arquivo.

## Regras

- **Quem baixa:** ADMIN, RH e GESTOR, os mesmos que veem o espelho da equipe. FINANCEIRO e FUNCIONARIO não. "Meu ponto" não tem botão.
- **Cálculo:** o do espelho, sem conta nova.
- **Um colaborador:** arquivo com uma aba, feito com os dados que já estão na tela.
- **Todos:** aba "Resumo", com uma linha por pessoa, e uma aba por pessoa, em ordem de nome.
- **Quem entra no arquivo de todos:**
  - ativos admitidos até o último dia do mês;
  - inativos com alguma marcação no mês, com o aviso "Inativo: confira as faltas após a saída".
- **Sem horário:** aparece só no Resumo, com as horas vazias e "Sem horário cadastrado".
- **Marcação incompleta:** não impede o download. O dia leva o aviso, e o Resumo conta os dias incompletos.
- **Mês atual:** "Parcial até dd/mm/aaaa" no topo e `-parcial` no nome do arquivo. **Mês futuro:** sem botões.
- **Horas:** número do Excel no formato `[hh]:mm`, que dá para somar. O saldo é texto com sinal ("+00:34", "-00:26"), porque o Excel não mostra hora negativa.
- **Totais:** valores já calculados, não fórmulas. Aparecem também na prévia do celular e do e-mail.
- **Datas:** data de verdade, no formato dd/mm/aaaa.
- **Dados pessoais:** só o nome, sem CPF. A ausência aparece como na tela, "Férias ou afastamento", sem tipo nem motivo.
- **Auditoria:** o download não é registrado, como a consulta ao espelho e o CSV dos vales.

## Arquivo

```text
Aba "Resumo"
Horas de 11/2026
Gerada em 30/12/2026 13:05. Conferência: não substitui o espelho oficial do relógio.
Colaborador | Horário   | Carga  | Trabalhado | Extras | Faltas | Saldo  | Dias incompletos | Observação
Ana Souza   | Horário 4 | 152:00 | 147:34     | 00:00  | 04:26  | -04:26 | 1                |
Bia Lima    |           |        |            |        |        |        |                  | Sem horário cadastrado

Aba "Ana Souza"
Horas de 11/2026: Ana Souza (Horário 4)
Gerada em 30/12/2026 13:05. Conferência: não substitui o espelho oficial do relógio.
Data       | Dia | Marcações               | Carga | Trabalhado | Extras | Faltas | Saldo  | Observação
02/11/2026 | seg |                         | 00:00 | 00:00      | 00:00  | 00:00  | 00:00  | Feriado
03/11/2026 | ter | 08:00 12:00 13:00 16:34 | 08:00 | 07:34      | 00:00  | 00:26  | -00:26 |
04/11/2026 | qua | 08:00 12:00 13:00       | 08:00 | 04:00      | 00:00  | 04:00  | -04:00 | Marcação incompleta
Total      |     |                         | ...
```

- O cabeçalho da tabela fica fixo ao rolar.
- **Nome da aba:** o do colaborador, sem os caracteres que o Excel recusa e com até 31. Nomes iguais recebem " (2)", " (3)".
- **Nome do arquivo:** `horas-2026-11.xlsx`, `horas-2026-11-ana-souza.xlsx` ou `horas-2026-12-parcial.xlsx`.

## Tela

Em "Espelho de ponto":

- **"Baixar planilha de todos"**, abaixo dos campos de colaborador e mês. Não exige escolher um colaborador.
- **"Baixar planilha"**, ao lado do nome, quando o espelho do colaborador está na tela.
- Durante a geração o botão fica desativado e mostra "Gerando…". A falha aparece na tela, com aviso para o leitor de tela.
- Sem ninguém no mês: "Nenhum colaborador para incluir neste mês."

## API

`GET /api/horas/equipe?mes=2026-11` (ADMIN, RH, GESTOR), só leitura. O mês é obrigatório.

```text
{ mes, de, ate, colaboradores: [
  { colaborador: { id, nome, ativo }, horario: { id, nome } | null, dias: [...], totais: {...} | null }
] }
```

Lê o mês de todos numa consulta por assunto, dentro da mesma fotografia do banco, em vez de uma requisição por pessoa. Não há migração.

## Limitações

- O sistema não guarda a data de desligamento: as faltas de quem saiu continuam contando até o fim do mês. Por isso o aviso.
- Inativo sem nenhuma marcação no mês não entra.
- Não há fechamento do mês: mudar uma marcação ou um horário depois muda a próxima planilha. A data de geração diz de quando é o arquivo.
- As colunas podem mudar quando a contabilidade disser o que precisa receber.

## Fora desta entrega

Importação do relógio (AFD), saldo do banco de horas, CPF, data de desligamento, fechamento do mês e planilha em "Meu ponto".
