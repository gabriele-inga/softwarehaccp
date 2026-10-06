# syntax=docker/dockerfile:1.7
# F-090: immagini di produzione self-hosted (api, worker, migrate, web) da un solo Dockerfile
# multi-target. I pacchetti del monorepo esportano i sorgenti `.ts`: api, worker e migrazioni
# girano con tsx. Costruzione: `docker compose -f infra/docker-compose.prod.yml build`.
ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    CI=true \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    HACCP_ENV_FILE=0
RUN corepack enable
WORKDIR /app

# Sorgenti e dipendenze di tutto il monorepo (lockfile bloccato). Dietro un proxy con ispezione
# TLS la sua CA si passa come secret di build `ca_aggiuntiva` (CA_AGGIUNTIVA nella compose):
# vale solo per questo passo e non resta nell'immagine. Senza, non cambia nulla.
FROM base AS sorgenti
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    --mount=type=secret,id=ca_aggiuntiva,required=false \
    if [ -s /run/secrets/ca_aggiuntiva ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca_aggiuntiva; fi \
 && pnpm install --frozen-lockfile

# PWA: build statica (service worker e manifest compresi), servita da Caddy.
FROM sorgenti AS build-web
RUN pnpm --filter @haccp/web build

# Solo le dipendenze di produzione di ogni servizio (con i pacchetti del monorepo copiati dentro).
FROM sorgenti AS deploy
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    --mount=type=secret,id=ca_aggiuntiva,required=false \
    if [ -s /run/secrets/ca_aggiuntiva ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca_aggiuntiva; fi \
 && pnpm --filter @haccp/api deploy --prod /out/api \
 && pnpm --filter @haccp/worker deploy --prod /out/worker \
 && pnpm --filter @haccp/db deploy --prod /out/db

FROM base AS api
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=3000
COPY --from=deploy --chown=node:node /out/api /app
USER node
WORKDIR /app
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/ready').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--import", "tsx", "src/main.ts"]

# Worker: immagine ufficiale di Playwright (Node 22, Chromium e le sue librerie e font) alla
# stessa versione di `playwright-core` del worker (un test controlla che coincidano).
FROM mcr.microsoft.com/playwright:v1.56.1-noble AS worker
ENV NODE_ENV=production \
    HACCP_ENV_FILE=0 \
    WORKER_BATTITO_FILE=/tmp/haccp-worker-battito \
    ANCORAGGIO_AUDIT_DIR=/var/lib/haccp/ancore-audit
RUN mkdir -p /var/lib/haccp/ancore-audit && chown -R pwuser:pwuser /var/lib/haccp
COPY --from=deploy --chown=pwuser:pwuser /out/worker /app
USER pwuser
WORKDIR /app
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD ["node", "--import", "tsx", "src/verifica-battito.ts"]
CMD ["node", "--import", "tsx", "src/main.ts"]

# Migrazioni (job una tantum a ogni avvio): ruoli, schema, RLS e coda dei job.
FROM base AS migrate
COPY --from=deploy /out/db /app
WORKDIR /app
CMD ["node", "--import", "tsx", "scripts/migra.ts"]

# Web: Caddy serve la PWA con gli header di sicurezza e fa da reverse proxy (api, MinIO).
FROM caddy:2.10-alpine AS web
COPY infra/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build-web /app/apps/web/dist /srv
