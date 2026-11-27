# Imagem do worker (pg-boss + sharp + PDFKit + poppler para rasterizar PDFs de pacotes de capas).
#   docker build -f infra/docker/worker.Dockerfile -t capaki-worker .
# Alpine: base recomendada pelo Snyk (sem falhas críticas/altas/médias; a Debian tinha). O sharp usa o binário
# musl dele. apk upgrade: correções de segurança publicadas depois da imagem base.
FROM node:24-alpine
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NODE_ENV=production
RUN apk upgrade --no-cache \
  && apk add --no-cache poppler-utils ca-certificates \
  && corepack enable && corepack prepare pnpm@10.34.7 --activate
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
WORKDIR /repo/apps/worker
USER node
# tsx direto (sem "pnpm exec"): o corepack não precisa baixar o pnpm a cada início do container.
CMD ["node_modules/.bin/tsx", "src/index.ts"]
