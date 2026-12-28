# CRUD de Colaboradores

Segundo módulo de negócio do DashPulse (RF12 e RF13), protegido por login e perfil, com registro de quem criou, editou, ativou ou desativou (RF05). Guarda o tipo de contrato (CLT ou estágio não obrigatório) e o salário de cada pessoa.

> **Status:** implementado.

## Rotas e permissões

| Rota | Perfis | Respostas |
|---|---|---|
| `GET /api/colaboradores?nome=&ativo=&pagina=&porPagina=` | ADMIN, RH, FINANCEIRO, GESTOR | 200, 400 |
| `GET /api/colaboradores/:id` | ADMIN, RH, FINANCEIRO, GESTOR | 200, 400, 404 |
| `POST /api/colaboradores` | ADMIN, RH | 201, 400, 409 |
| `POST /api/colaboradores/importar` | ADMIN, RH | 200, 400, 409, 413 |
| `PUT /api/colaboradores/:id` | ADMIN, RH | 200, 400, 404, 409 |
| `PATCH /api/colaboradores/:id/status` | ADMIN, RH | 200, 400, 404, 409 |
| `PATCH /api/colaboradores/:id/salario` | ADMIN, RH, FINANCEIRO | 200, 400, 404, 409 |

Sem token a resposta é `401`. `FUNCIONARIO` não acessa nenhuma rota (`403`).

- O `GESTOR` recebe os colaboradores **sem `cpf`, `email`, `telefone` e `salario`** (LGPD).
- `nome` busca um trecho, sem diferenciar maiúsculas. `ativo` aceita `true` ou `false`.
- A listagem é paginada: `pagina` começa em 1 e `porPagina` vai de 1 a 100 (padrão 50). A resposta é `{ itens, pagina, porPagina, total }`, com `total` contando todos os que passam no filtro.
- O `PATCH` recebe `{ "ativo": false }` para desativar e `{ "ativo": true }` para reativar.
- O `PATCH` de salário recebe `{ "salario": 4000 }` e não muda mais nada: é a única alteração do FINANCEIRO no cadastro.
- Ninguém muda o próprio salário, em nenhuma rota (`409`): outra pessoa autorizada precisa fazer isso. A regra usa o usuário ligado ao colaborador.
- Não há `DELETE`: colaborador é só desativado (RF13).
- Desativar **bloqueia o login** do usuário ligado, na mesma transação: derruba as sessões, apaga o link de senha e registra na auditoria do usuário. Reativar não devolve o acesso, que o ADMIN ativa em Usuários.
- Ninguém desativa o próprio cadastro (`409`), e o de um ADMIN só outro ADMIN desativa (`403`).

## Campos

| Campo | Regra |
|---|---|
| `nome` | Obrigatório, até 100 caracteres, com ao menos um caractere visível e sem caracteres de controle |
| `cpf` | Obrigatório, válido e único. Aceita com ou sem pontuação; é gravado só com números |
| `email` | Opcional, até 254 caracteres, gravado em minúsculas |
| `telefone` | Opcional, até 20 caracteres: números, espaço, `(`, `)`, `+` e `-`, com ao menos um número |
| `dataAdmissao` | Obrigatória, `AAAA-MM-DD`, de 1900 até um ano à frente de hoje |
| `tipoContrato` | `CLT` ou `ESTAGIO` |
| `salario` | Positivo, até 2 casas. No estágio é a bolsa. Devolvido como texto |
| `dataFim` | Obrigatória no estágio; sempre posterior à admissão |
| `cargoId` | Cargo existente |

Exemplo de corpo para `POST` e `PUT`:

```json
{
  "nome": "Ana Souza",
  "cpf": "529.982.247-25",
  "email": "ana@empresa.com",
  "dataAdmissao": "2026-03-02",
  "tipoContrato": "ESTAGIO",
  "salario": 1200,
  "dataFim": "2027-03-01",
  "cargoId": 1
}
```

O `PUT` substitui o cadastro inteiro: sem `email`, `telefone` ou `dataFim`, o valor atual é apagado. Ele não muda o `ativo`.

## Regra do estágio

Um estagiário **ativo** não pode ocupar cargo com mais de 30 horas semanais (Lei 11.788/2008). A resposta é `409` ao:

- cadastrar ou editar o colaborador;
- reativar um estagiário cujo cargo passou de 30 horas;
- aumentar a carga de um cargo que tem estagiário ativo.

Estagiários desativados não contam.

## Importar de uma planilha

Em **Colaboradores > Importar planilha**, ADMIN e RH cadastram até 200 pessoas de uma vez, a partir de um arquivo CSV. A tela tem um modelo para baixar.

1. Cadastre antes os cargos que faltarem: a importação não cria cargos.
2. Preencha a planilha e salve como CSV, pelo Excel ou pelo Google Sheets.
3. Escolha o arquivo. A tela mostra os problemas de todas as linhas, com o número de cada uma, e nada é gravado.
4. Sem problemas, confirme. Entram todos ou ninguém.

| Coluna | Como preencher |
|---|---|
| `nome`, `cpf` | Obrigatórios. Os zeros que o Excel apaga do começo do CPF são repostos |
| `cargo` | Nome de um cargo cadastrado, sem diferenciar maiúsculas |
| `contrato` | `CLT` ou `Estágio` |
| `salario` | Como `3.500,00` |
| `admissao` | `DD/MM/AAAA` ou `AAAA-MM-DD` |
| `termino` | Data no mesmo formato da admissão. Obrigatório só no estágio |
| `email`, `telefone` | Opcionais |

A ordem das colunas não importa, e os títulos podem ter acentos e maiúsculas. Outras colunas são ignoradas, e a tela diz quais.

O navegador lê o CSV e envia JSON para a API:

```json
{ "confirmar": false, "colaboradores": [{ "nome": "Ana Souza", "cpf": "529.982.247-25" }] }
```

Cada item tem os mesmos campos do `POST`. A resposta é `{ importados, erros: [{ indice, mensagem }] }`, com `indice` contado a partir de 0. Com algum erro, ou com `confirmar: false`, `importados` é 0 e nada é gravado. Na auditoria, cada pessoa tem o próprio registro, com `detalhes: { "origem": "importacao" }`.

## Documentos

Contrato e documentos (RF14) são [anexos](READMEanexo.md), na tela de edição.

## Limitações conhecidas

- O limite de 2 anos de estágio não é verificado, porque há exceção (pessoa com deficiência) que o sistema não registra.
- O e-mail pode se repetir entre colaboradores.
- A importação só cadastra: não atualiza quem já existe, e todos entram como ativos. Quem já saiu é desativado depois, pela tela.

## Decisões

1. **O service tira CPF, contatos e salário da resposta**, conforme o perfil. A lista é de quem pode ver, então um perfil novo começa sem ver.
2. **A linha do cargo é travada** durante a gravação, para uma edição simultânea não furar a regra das 30 horas.
3. **As datas são gravadas e lidas em UTC**, para o dia não mudar com o fuso.
4. **A alteração e a auditoria vão na mesma transação.** Na edição, `detalhes` guarda o colaborador como estava (`{ anterior }`).

## Fora do escopo

- Vínculo com o usuário de login
- Histórico de salário
