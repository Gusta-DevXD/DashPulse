# CRUD de Cargos

Primeiro módulo de negócio do DashPulse (RF15), protegido por login e perfil, com registro de quem criou, editou ou excluiu (RF05).

> **Status:** implementado. As tabelas `Cargo` e `LogAuditoria` já existiam no banco, então não houve migração.

## Rotas e permissões

| Rota | Perfis | Respostas |
|---|---|---|
| `GET /api/cargos` | ADMIN, RH, FINANCEIRO, GESTOR | 200 |
| `GET /api/cargos/:id` | ADMIN, RH, FINANCEIRO, GESTOR | 200, 404 |
| `GET /api/cargos/:id/historico` | ADMIN, RH | 200, 400, 404 |
| `POST /api/cargos` | ADMIN, RH | 201, 400, 409 (nome repetido) |
| `PUT /api/cargos/:id` | ADMIN, RH | 200, 400, 404, 409 (nome repetido ou carga acima de 30h com estagiário ativo) |
| `DELETE /api/cargos/:id` | ADMIN, RH | 200, 404, 409 (há colaborador no cargo, ativo ou não) |

Sem token a resposta é `401`. `FUNCIONARIO` não acessa nenhuma rota (`403`), porque o cargo tem salário de referência. O `GESTOR` recebe os cargos sem o `salarioReferencia`, que revelaria o salário de quem ocupa sozinho um cargo.

## Campos

| Campo | Regra |
|---|---|
| `nome` | Obrigatório, até 100 caracteres, sem espaços nas pontas, único. Precisa ter um caractere visível e não aceita caracteres de controle |
| `descricao` | Opcional, até 500 caracteres. Vazia vira `null` |
| `salarioReferencia` | Positivo, até 2 casas decimais. Devolvido como texto (ex.: `"3500.00"`) |
| `cargaHorariaSemanal` | Inteiro de 1 a 44 |

Com estagiário ativo no cargo, a carga não pode passar de 30 horas. Veja [READMEcolaborador.md](READMEcolaborador.md).

O caractere nulo (`\u0000`), os caracteres de controle e os que invertem a direção do texto são recusados nos dois campos de texto. A descrição aceita quebra de linha e tabulação.

Exemplo de corpo para `POST` e `PUT`:

```json
{ "nome": "Analista", "descricao": "Analista de RH", "salarioReferencia": 3500, "cargaHorariaSemanal": 40 }
```

O `PUT` substitui o cargo inteiro: sem `descricao`, a descrição atual é apagada.

## Histórico de alterações (RF16)

A tela de edição do cargo mostra o que mudou, quando e quem mudou, da alteração mais nova para a mais antiga. Só `ADMIN` e `RH` veem.

Não há tabela própria: o histórico é lido da `LogAuditoria`. Cada edição guarda como o cargo estava antes; o "depois" é o "antes" da edição seguinte ou, na mais recente, o cargo atual. A regra fica em `src/shared/regras/historico-cargo.ts`.

Resposta de `GET /api/cargos/:id/historico`:

```json
{
  "ok": true,
  "data": [
    {
      "quando": "2026-12-23T17:10:00.000Z",
      "autor": "rh@empresa.com",
      "acao": "EDITAR",
      "mudancas": [{ "campo": "salarioReferencia", "de": "3200.00", "para": "3500.00" }]
    },
    { "quando": "2026-12-18T14:30:00.000Z", "autor": "admin@empresa.com", "acao": "CRIAR", "mudancas": [] }
  ]
}
```

- Salvar sem mudar nada fica na auditoria, mas não aparece no histórico.
- Edições gravadas antes de a auditoria guardar o valor anterior vêm com `mudancas: null` e aparecem como "Alterado (sem detalhes)".

## Limitações conhecidas

- O nome único diferencia maiúsculas: "Analista" e "analista" são dois cargos.
- Um caractere invisível no meio do nome é aceito, então dois cargos podem parecer iguais na tela.
- O `id` na URL aceita formas como `0x1` e `1e0`, lidas como `1`.
- O histórico de um cargo excluído continua na auditoria, mas não aparece em nenhuma tela. Não há paginação.
- Na tela, a mudança de descrição aparece só como "Descrição alterada", sem o texto anterior.

## Decisões

1. **Excluir apaga a linha**, mas só se nenhum colaborador usar o cargo. O registro da exclusão fica na auditoria.
2. **A alteração e o registro na auditoria vão na mesma transação:** ou os dois são gravados, ou nenhum.
3. **A auditoria guarda quem, o quê e quando** (`CRIAR`, `EDITAR`, `EXCLUIR`). Na edição e na exclusão, `detalhes` guarda a linha como estava (`{ anterior }`). É dela que sai o histórico (RF16).

## Etapas

Cada etapa é um commit e compila sozinha.

- [x] **Etapa 1: base compartilhada** (login e `/me` continuam iguais)
  - `src/shared/database/pool.ts`: um único `Pool`, com o tratamento de `error`
  - `src/modules/auth/autenticar.ts`: o `autenticar` pronto, para qualquer módulo usar
  - `src/shared/database/auditoria.ts`: função `registrarAuditoria`
  - Commit: `refactor: compartilha pool e autenticação entre módulos`

- [x] **Etapa 2: contratos e validação**
  - `modules/cargo/dto/cargo.dto.ts` e `modules/cargo/interfaces/cargo.interfaces.ts`
  - Commit: `feat: adiciona validação e contratos de cargo`

- [x] **Etapa 3: repository**
  - `modules/cargo/repositories/cargo.repository.ts`: SQL e auditoria em transação
  - Commit: `feat: adiciona repositório de cargos com auditoria`

- [x] **Etapa 4: service**
  - `modules/cargo/services/cargo.service.ts`: validação, 404 e 409
  - Commit: `feat: adiciona regras de negócio de cargos`

- [x] **Etapa 5: controller e rotas**
  - `cargo.controller.ts`, `cargo.routes.ts` e registro em `server.ts`
  - Commit: `feat: adiciona rotas de cargos`

- [x] **Etapa 6: documentação final**
  - Este arquivo, `README.md` e `CLAUDE.md`
  - Commit: `docs: documenta o CRUD de cargos`

## Fora do escopo

- Paginação
