# Três imagens saem daqui:
#   docker build -t dashpulse .                             a aplicação (API + telas)
#   docker build --target migrar -t dashpulse-migrar .      aplica as migrações no banco
#   docker build --target backup -t dashpulse-backup .      faz o backup do banco

# PostgreSQL usado no backup: não pode ser mais antigo que o do servidor
ARG PG_VERSAO=16

# Node usado em todos os estágios, fixado pelo resumo (sha256): a tag pode mudar de conteúdo.
# O Dependabot propõe as atualizações
FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS base

# Build das telas
FROM base AS telas
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Build da API
FROM base AS api
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci
COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run build:dist

# Migrações: precisam do CLI do Prisma, que fica fora da imagem da aplicação
FROM api AS migrar
# Sem envio de dados de uso do CLI
ENV PRISMA_DISABLE_TELEMETRY=1
COPY backend/prisma.config.ts ./
COPY backend/prisma ./prisma
# O Prisma grava em migrations/app/refs depois de migrar
COPY --chown=node:node backend/migrations ./migrations
USER node
CMD ["node_modules/.bin/prisma", "db", "migrate"]

# Backup do banco: usa o pg_dump e o gpg que a imagem do PostgreSQL já traz
FROM postgres:${PG_VERSAO} AS backup
COPY backup/ /backup/
# A lista de tabelas que o teste exige vem dos models
COPY backend/prisma/schema.prisma /backup/
# Um volume novo montado aqui já nasce com este dono
RUN mkdir /backups && chown postgres:postgres /backups
USER postgres
# A imagem base prepararia um servidor: aqui roda só o script
ENTRYPOINT []
CMD ["bash", "/backup/fazer.sh"]

# Só o que a API usa para rodar
FROM base AS dependencias
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# A aplicação. É o último estágio: o que sai sem --target
FROM base
ENV NODE_ENV=production HOST=0.0.0.0 PASTA_TELAS=/app/telas
WORKDIR /app
COPY --from=dependencias /app/node_modules ./node_modules
COPY backend/package.json ./
COPY --from=api /app/backend/dist ./dist
COPY --from=telas /app/frontend/dist ./telas
# Sem privilégios de administrador dentro do contêiner
USER node
EXPOSE 3333
# O Docker marca o contêiner como doente se a API ou o banco pararem de responder
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3333)+'/saude').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/server.js"]
