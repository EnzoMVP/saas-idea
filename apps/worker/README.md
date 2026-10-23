# Worker

Consome as filas do pg-boss (`@capaki/queue`). Tarefas registradas em `src/jobs/index.ts`.

## Requisitos do container (produção)

Imagem **glibc** (`node:24-trixie-slim`, não Alpine — binários do sharp) com:

```dockerfile
RUN apt-get update \
  && apt-get install -y --no-install-recommends poppler-utils \
  && rm -rf /var/lib/apt/lists/*
ENV MALLOC_ARENA_MAX=2
USER node
```

- `poppler-utils` fornece o `pdftoppm`, usado para rasterizar PDFs dentro de pacotes .zip a 300 DPI
  (`src/lib/images.ts`). Sem ele, PDFs viram capas com erro "Ainda não conseguimos ler PDF neste servidor".
- Rode como usuário sem privilégio (PDFs maliciosos existem); o `pdftoppm` tem timeout e limite de 50 páginas.

## Desenvolvimento sem poppler (Windows)

```
docker build -t capaki-pdftoppm -f infra/dev/pdftoppm.Dockerfile infra/dev
# no .env:
PDFTOPPM_DOCKER_IMAGE=capaki-pdftoppm
```

O worker detecta: `pdftoppm` local → `PDFTOPPM_BIN` → container `PDFTOPPM_DOCKER_IMAGE` → aviso no log.

## Tarefas de capas e upload

| Fila                      | Concorrência | O que faz                                                                                  |
| ------------------------- | ------------ | ------------------------------------------------------------------------------------------ |
| `cover-art.process`       | 2            | original → sRGB 8 bits (mantém byte a byte se já está certo), `web.webp` 1200px, `thumb.webp` 400px, `syncDesigns` |
| `import.zip`              | 1            | .zip do celular → baixa para disco, lê com zip.js, cria e processa cada capa, relatório final |
| `customer-upload.process` | 2            | foto da cliente (JPG/PNG/HEIC) → original sRGB (HEIC vira JPEG) + `web.webp` 1600px          |

Testes de integração (Postgres + S3 locais):

```
cd apps/worker && node --env-file=../../.env ../../node_modules/vitest/vitest.mjs run src/jobs/assets
```

Arquivos de teste realistas: `pnpm --filter @capaki/worker exec tsx src/lib/images.fixtures.ts` (gera em `tmp/fixtures`).
