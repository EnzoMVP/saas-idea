# Só desenvolvimento: pdftoppm (poppler-utils) para máquinas sem poppler (ex.: Windows).
# Em produção o próprio container do worker instala poppler-utils (ver apps/worker/README.md).
#   docker build -t capaki-pdftoppm -f infra/dev/pdftoppm.Dockerfile infra/dev
#   PDFTOPPM_DOCKER_IMAGE=capaki-pdftoppm  (no .env)
FROM alpine:3.24
RUN apk upgrade --no-cache && apk add --no-cache poppler-utils
USER nobody
WORKDIR /work
