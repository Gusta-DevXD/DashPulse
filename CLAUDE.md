# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

DashPulse is an HR and finance management system (RH e financeiro). Only login is implemented; the other modules are planned. `docs/readmeDashPulse.md` holds the functional requirements (RF01–RF44, tagged MVP / Fase 2 / 2ª etapa), and `docs/READMELogin.md` describes the login module and what is still pending in it.

## Commands

`backend/` and `frontend/` are independent npm projects; there is no root `package.json`.

```bash
docker compose up -d          # PostgreSQL 16 on :5432 (from the repo root)

# backend/ (first run: npm install, then copy .env.example to .env)
npm run prisma:generate       # prisma contract emit: regenerates prisma/schema.json and schema.d.ts
npm run prisma:migrate        # runs the init migration file
npm run prisma:seed           # upserts admin@empresa.com / 123456 (ADMIN)
npm run start:dev             # API on http://localhost:3333, no hot reload
npx tsc --noEmit              # type-check

# frontend/
npm run dev                   # http://localhost:5173
npm run build                 # tsc -b && vite build
npm run lint                  # eslint; the backend has no linter
```

No test framework is configured in either project. Login is checked manually with `POST /api/auth/login` (cases in `docs/READMELogin.md`); `GET /saude` is the health check.

### Script pitfalls

- `.env.example` contains placeholders. For local development, `DATABASE_URL` must match `docker-compose.yml`: `postgresql://gestao:gestao_dev@localhost:5432/gestao`.
- `start:watch` does not load `.env`, so `DATABASE_URL` is empty and `JWT_SECRET` silently falls back to a hardcoded dev secret in `token.provider.ts`. Use `start:dev`.
- `prisma:migrate` hardcodes the path of the `20261214T1807_init` migration. A new migration will not run until the script is updated.
- `start:dist` does not match `tsconfig.json`: with `rootDir: "."` the output lands in `dist/src/server.js`, not `dist/server.js`, and it is emitted as CommonJS while `package.json` sets `"type": "module"`. Development runs through `tsx`.
- If login returns 401 unexpectedly, check for another PostgreSQL on port 5432 (common on Windows): the seed and API may be using a different database than the container.

## Architecture

### Backend (Express 5, TypeScript)

Features live in `backend/src/modules/<module>/` and are mounted in `src/server.ts`. `modules/auth` is the only one so far:

- `routes/` is the composition root. `authRoutes(authService?)` builds the concrete repository and providers, injects them through constructors, and accepts a replacement service.
- `services/` depends only on the contracts in `interfaces/`, not on concrete classes. It also does the Zod validation (schemas in `dto/`); the controller passes `req.body` through unvalidated.
- The service throws `AuthError(codigo, message)`, and the controller maps it to HTTP: `VALIDACAO_INVALIDA` is 400, any other `AuthError` is 401, anything else is 500.
- Responses use the envelope `{ ok: true, data }` or `{ ok: false, error }`.

The service lowercases the email before an exact-match lookup, so emails must be stored in lowercase or that user cannot log in.

The JWT carries `{ id, email, perfil }` and expires in 24h. Nothing verifies it yet: there is no auth or per-profile middleware, so any new route is public until that exists. Profiles are `ADMIN`, `FINANCEIRO`, `RH`, `GESTOR` and `FUNCIONARIO` (access per profile is in the README).

### Database: Prisma for schema, `pg` for queries

Prisma 8 (RC) is used only for the contract and migrations. Runtime queries, including the seed, are parameterized SQL through a `pg` `Pool`, because `@prisma/client` v8 is not published. Don't import a Prisma client.

- `prisma/schema.prisma` is the source of truth; `prisma/schema.json` and `schema.d.ts` are generated, so don't edit them.
- Tables and columns keep Prisma's casing and need double quotes in SQL: `"Usuario"`, `"senhaHash"`.
- `LogAuditoria` exists in the schema but nothing writes to it yet. It is meant for the upcoming Cargo and Colaborador CRUD.

### Frontend (React 19, Vite)

Still the Vite starter template, with no routing or API calls. Tailwind 4 is installed but not enabled: `@tailwindcss/vite` is missing from `vite.config.ts` and the CSS doesn't import `tailwindcss`. The API has no CORS setup and Vite has no proxy, so one of them is needed before the frontend can call the backend.

## Conventions

- Domain names, comments, API messages and docs are in Portuguese (`buscarPorEmail`, `senhaHash`, `perfil`).
- One branch per task (`feat/...`, `fix/...`), keeping `main` working. Small commits prefixed with `chore:`, `feat:` or `fix:`; tags mark deliveries.
- Prisma commands recreate `.agents/`, `.claude/`, `.cursor/` and `.devin/`. They are gitignored on purpose and must not be committed, so anything placed in `.claude/` is not shared through git.
