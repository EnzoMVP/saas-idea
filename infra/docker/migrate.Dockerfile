# Job de release: aplica migrações (como dono das tabelas), garante as fontes da plataforma (idempotente; sem
# elas o editor fica sem fontes) e sai. Falha ao baixar fontes só avisa: o deploy segue e a próxima subida tenta de novo.
# Este container também serve para tarefas de manutenção (ex.: criar a loja de demonstração, docs/deploy.md).
FROM node:24-trixie-slim
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/* \
  && corepack enable && corepack prepare pnpm@10.34.7 --activate
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
CMD ["sh", "-c", "pnpm db:migrate && (pnpm db:seed-fonts || echo 'AVISO: fontes da plataforma não instaladas; rode o deploy de novo')"]
