# Só desenvolvimento: pdftoppm (poppler-utils) para máquinas sem poppler (ex.: Windows).
# Em produção o próprio container do worker instala poppler-utils (ver apps/worker/README.md).
#   docker build -t capaki-pdftoppm -f infra/dev/pdftoppm.Dockerfile infra/dev
#   PDFTOPPM_DOCKER_IMAGE=capaki-pdftoppm  (no .env)
FROM debian:trixie-slim
RUN apt-get update \
  && apt-get upgrade -y --no-install-recommends \
  && apt-get install -y --no-install-recommends poppler-utils \
  && rm -rf /var/lib/apt/lists/*
USER nobody
WORKDIR /work
