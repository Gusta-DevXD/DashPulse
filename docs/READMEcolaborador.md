# CRUD de Colaboradores

Segundo módulo de negócio do DashPulse (RF12 e RF13), com auditoria (RF05). O RH registra quem trabalha na empresa, com o **tipo de contrato** (CLT ou estágio não obrigatório) e o **salário de cada pessoa**.

> **Status:** planejado. A tabela `Colaborador` já existe, mas falta migrar os campos de contrato.

## Decisões

- GESTOR consulta colaboradores **sem ver o salário**.
- Colaborador não é apagado, só ativado ou desativado (RF13). Não há rota `DELETE`.
- Estágio exige data de término, posterior à admissão. Em CLT ela é opcional. O limite de 2 anos não é bloqueado, porque há exceção (pessoa com deficiência) que o sistema não registra.
- Estagiário não entra em cargo com mais de 30 horas semanais. A regra vale também ao editar o cargo: subir a carga acima de 30h com estagiário nele responde 409.
- CPF validado pelos dígitos, gravado só com números e único.
- Fora do escopo: anexos (RF14, plano próprio), vínculo com usuário de login (`usuarioId`), acesso do FUNCIONARIO (RF42), histórico de salário, paginação e frontend.

## Rotas e permissões

| Rota | Perfis | Respostas |
|---|---|---|
| `GET /api/colaboradores?nome=&ativo=` | ADMIN, RH, FINANCEIRO, GESTOR | 200, 400 |
| `GET /api/colaboradores/:id` | os mesmos | 200, 404 |
| `POST /api/colaboradores` | ADMIN, RH | 201, 400, 409 |
| `PUT /api/colaboradores/:id` | ADMIN, RH | 200, 400, 404, 409 |
| `PATCH /api/colaboradores/:id/status` (`{ "ativo": false }`) | ADMIN, RH | 200, 400, 404 |

A busca por nome é parcial e não diferencia maiúsculas. A resposta para GESTOR não tem o campo `salario`.

## Campos

| Campo | Regra |
|---|---|
| `nome` | Obrigatório, mesmas regras do nome do cargo |
| `cpf` | Obrigatório, válido, único |
| `email`, `telefone` | Opcionais |
| `dataAdmissao` | Obrigatória, `AAAA-MM-DD` |
| `tipoContrato` | `CLT` ou `ESTAGIO` |
| `salario` | Positivo, até 2 casas; devolvido como texto |
| `dataFim` | Obrigatória no estágio |
| `cargoId` | Precisa existir |

## Como construir

Mesmas camadas do módulo `cargo` (`backend/src/modules/colaborador/`: dto, interfaces, repository, service, controller, routes).

Para esconder o salário: **o service recebe o perfil e remove o campo**. É a opção escolhida porque fica junto das demais regras. Alternativas descartadas: filtrar no controller (regra fora do lugar) e usar consultas SQL separadas por perfil (duplicação).

Reaproveitar:

- `backend/src/shared/database/`: `pool.ts`, `transacao.ts` (`emTransacao`), `auditoria.ts` (`registrarAuditoria`, ganhando as ações `ATIVAR` e `DESATIVAR`)
- `backend/src/modules/auth/autenticar.ts` e `middlewares/autorizar.middleware.ts`
- `backend/src/shared/errors/app-error.ts`
- As checagens de caractere nulo e visível de `modules/cargo/dto/cargo.dto.ts`, movidas para `shared/`
- O `CargoIdSchema` como base do id, também movido para `shared/`

Cuidados:

- `dataAdmissao` é `timestamptz`: gravar e ler em UTC, para o dia não mudar com o fuso.
- A checagem das 30 horas trava a linha do cargo na transação (`SELECT ... FOR SHARE`), para uma edição simultânea não furar a regra.

## Etapas

Cada etapa é um commit.

- [ ] **Etapa 1:** `docs/READMEcolaborador.md` com este plano. `docs: plano do CRUD de colaboradores`
- [ ] **Etapa 2:** Schema: enum `TipoContrato`, `salario NumericString(10, 2)`, `dataFim DateTime?` em `backend/prisma/schema.prisma`; `prisma contract emit` e `prisma migration plan`. Antes, confirmar que a tabela `Colaborador` está vazia (as colunas novas são obrigatórias). `feat: adiciona dados de contrato ao colaborador`
- [ ] **Etapa 3:** Validações compartilhadas em `shared/`. `refactor: compartilha validações de texto e id`
- [ ] **Etapa 4:** DTO e interfaces. `feat: adiciona validação e contratos de colaboradores`
- [ ] **Etapa 5:** Repository. `feat: adiciona repositório de colaboradores`
- [ ] **Etapa 6:** Service (409, 30 horas, salário por perfil). `feat: adiciona regras de negócio de colaboradores`
- [ ] **Etapa 7:** Controller, rotas e `server.ts`. `feat: adiciona rotas de colaboradores`
- [ ] **Etapa 8:** Regra das 30 horas na edição de cargo (`cargo.repository.ts`, `cargo.service.ts`). `feat: impede estagiário em cargo acima de 30 horas`
- [ ] **Etapa 9:** Documentação: `README.md`, `CLAUDE.md`, `docs/READMEcargo.md`. `docs: documenta o CRUD de colaboradores`

## Verificação

- A cada etapa: `npx tsc --noEmit` em `backend/`.
- Depois das etapas 7 e 8: testes HTTP contra um PostgreSQL descartável (perfis por rota, salário ausente para GESTOR, CPF inválido e repetido, regras de estágio, ativar e desativar, auditoria, concorrência) e a regressão de cargos e login.
