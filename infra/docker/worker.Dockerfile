# Imagem do worker (pg-boss + sharp + PDFKit + poppler para rasterizar PDFs de pacotes de capas).
#   docker build -f infra/docker/worker.Dockerfile -t capaki-worker .
FROM node:24-trixie-slim
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NODE_ENV=production
# upgrade: correções de segurança do sistema publicadas depois da imagem base.
RUN apt-get update \
  && apt-get upgrade -y --no-install-recommends \
  && apt-get install -y --no-install-recommends poppler-utils ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable && corepack prepare pnpm@10.34.7 --activate
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
WORKDIR /repo/apps/worker
USER node
# tsx direto (sem "pnpm exec"): o corepack não precisa baixar o pnpm a cada início do container.
CMD ["node_modules/.bin/tsx", "src/index.ts"]
