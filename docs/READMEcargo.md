# CRUD de Cargos

Primeiro módulo de negócio do DashPulse (RF15), protegido por login e perfil, com registro de quem criou, editou ou excluiu (RF05).

> **Status:** planejado. As tabelas `Cargo` e `LogAuditoria` já existem no banco, então não há migração.

## Rotas e permissões

| Rota | Perfis | Respostas |
|---|---|---|
| `GET /api/cargos` | ADMIN, RH, FINANCEIRO, GESTOR | 200 |
| `GET /api/cargos/:id` | ADMIN, RH, FINANCEIRO, GESTOR | 200, 404 |
| `POST /api/cargos` | ADMIN, RH | 201, 400, 409 (nome repetido) |
| `PUT /api/cargos/:id` | ADMIN, RH | 200, 400, 404, 409 |
| `DELETE /api/cargos/:id` | ADMIN, RH | 200, 404, 409 (há colaborador no cargo) |

Sem token a resposta é `401`. `FUNCIONARIO` não acessa nenhuma rota (`403`), porque o cargo tem salário de referência.

## Campos

| Campo | Regra |
|---|---|
| `nome` | Obrigatório, sem espaços nas pontas, único |
| `descricao` | Opcional |
| `salarioReferencia` | Positivo, até 2 casas decimais. Devolvido como texto (ex.: `"3500.00"`) |
| `cargaHorariaSemanal` | Inteiro de 1 a 44 |

## Decisões

1. **Excluir apaga a linha**, mas só se nenhum colaborador usar o cargo. O registro da exclusão fica na auditoria.
2. **A alteração e o registro na auditoria vão na mesma transação:** ou os dois são gravados, ou nenhum.
3. **A auditoria guarda quem, o quê e quando** (`CRIAR`, `EDITAR`, `EXCLUIR`), não os valores antigos. O histórico de valores é o RF16, da Fase 2.

## Etapas

Cada etapa é um commit e compila sozinha.

- [ ] **Etapa 1: base compartilhada** (login e `/me` continuam iguais)
  - `src/shared/database/pool.ts`: um único `Pool`, com o tratamento de `error`
  - `src/modules/auth/autenticar.ts`: o `autenticar` pronto, para qualquer módulo usar
  - `src/shared/database/auditoria.ts`: função `registrarAuditoria`
  - Commit: `refactor: compartilha pool e autenticação entre módulos`

- [ ] **Etapa 2: contratos e validação**
  - `modules/cargo/dto/cargo.dto.ts` e `modules/cargo/interfaces/cargo.interfaces.ts`
  - Commit: `feat: adiciona validação e contratos de cargo`

- [ ] **Etapa 3: repository**
  - `modules/cargo/repositories/cargo.repository.ts`: SQL e auditoria em transação
  - Commit: `feat: adiciona repositório de cargos com auditoria`

- [ ] **Etapa 4: service**
  - `modules/cargo/services/cargo.service.ts`: validação, 404 e 409
  - Commit: `feat: adiciona regras de negócio de cargos`

- [ ] **Etapa 5: controller e rotas**
  - `cargo.controller.ts`, `cargo.routes.ts` e registro em `server.ts`
  - Commit: `feat: adiciona rotas de cargos`

- [ ] **Etapa 6: documentação final**
  - Este arquivo, `README.md` e `CLAUDE.md`
  - Commit: `docs: documenta o CRUD de cargos`

## Fora do escopo

- Colaboradores
- Paginação
- Histórico dos valores alterados (RF16)
