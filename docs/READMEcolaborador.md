# CRUD de Colaboradores

Segundo módulo de negócio do DashPulse (RF12 e RF13), protegido por login e perfil, com registro de quem criou, editou, ativou ou desativou (RF05). Guarda o tipo de contrato (CLT ou estágio não obrigatório) e o salário de cada pessoa.

> **Status:** implementado.

## Rotas e permissões

| Rota | Perfis | Respostas |
|---|---|---|
| `GET /api/colaboradores?nome=&ativo=&pagina=&porPagina=` | ADMIN, RH, FINANCEIRO, GESTOR | 200, 400 |
| `GET /api/colaboradores/:id` | ADMIN, RH, FINANCEIRO, GESTOR | 200, 400, 404 |
| `POST /api/colaboradores` | ADMIN, RH | 201, 400, 409 |
| `PUT /api/colaboradores/:id` | ADMIN, RH | 200, 400, 404, 409 |
| `PATCH /api/colaboradores/:id/status` | ADMIN, RH | 200, 400, 404, 409 |

Sem token a resposta é `401`. `FUNCIONARIO` não acessa nenhuma rota (`403`).

- O `GESTOR` recebe os colaboradores **sem `cpf`, `email`, `telefone` e `salario`** (LGPD).
- `nome` busca um trecho, sem diferenciar maiúsculas. `ativo` aceita `true` ou `false`.
- A listagem é paginada: `pagina` começa em 1 e `porPagina` vai de 1 a 100 (padrão 50). A resposta é `{ itens, pagina, porPagina, total }`, com `total` contando todos os que passam no filtro.
- O `PATCH` recebe `{ "ativo": false }` para desativar e `{ "ativo": true }` para reativar.
- Não há `DELETE`: colaborador é só desativado (RF13).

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

## Limitações conhecidas

- O limite de 2 anos de estágio não é verificado, porque há exceção (pessoa com deficiência) que o sistema não registra.
- O e-mail pode se repetir entre colaboradores.

## Decisões

1. **O service tira CPF, contatos e salário da resposta**, conforme o perfil. A lista é de quem pode ver, então um perfil novo começa sem ver.
2. **A linha do cargo é travada** durante a gravação, para uma edição simultânea não furar a regra das 30 horas.
3. **As datas são gravadas e lidas em UTC**, para o dia não mudar com o fuso.
4. **A alteração e a auditoria vão na mesma transação.** Na edição, `detalhes` guarda o colaborador como estava (`{ anterior }`).

## Fora do escopo

- Anexos (RF14)
- Vínculo com o usuário de login
- Acesso do funcionário aos próprios dados (RF42)
- Histórico de salário
- Front-end
