# Imagem do app web (Next.js standalone). Build a partir da raiz do repositório:
#   docker build -f infra/docker/web.Dockerfile -t capaki-web .
# Debian 13 (trixie): base recomendada pelo Snyk (a bookworm tinha 1 crítica e 4 altas).
FROM node:24-trixie-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@10.34.7 --activate
WORKDIR /repo

FROM base AS build
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
# Toda NEXT_PUBLIC_* é gravada no build: precisa vir como ARG aqui e em infra/docker-compose.prod.yml.
ARG NEXT_PUBLIC_BRAND_NAME=Capricha
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY
ARG NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY
ARG NEXT_PUBLIC_DEMO_STORE_SLUG
ARG NEXT_PUBLIC_MEDIA_BASE_URL
RUN pnpm --filter @capaki/web build

FROM node:24-trixie-slim AS runtime
# Correções de segurança do sistema publicadas depois da imagem base.
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /repo/apps/web/public ./apps/web/public
# Fontes da interface usadas pela folha de teste (lidas via import.meta.url no print-engine)
COPY --from=build /repo/packages/print-engine/assets ./packages/print-engine/assets
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
