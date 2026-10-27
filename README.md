# Capaki (nome provisório)

Loja de papelaria personalizada para vendedoras: a cliente monta a capa no link da loja e a vendedora recebe o PDF
pronto para imprimir. Especificação em `docs/ESPECIFICACAO.md`; estado atual em `docs/HANDOFF.md`.

## Rodar no seu computador

Precisa de **Node 24**, **pnpm** (`corepack enable` instala) e **Docker** (Docker Desktop no Windows/macOS).

```bash
git clone https://github.com/EnzoMVP/saas-idea.git
cd saas-idea
pnpm install

cp .env.example .env
cp .env.example apps/web/.env.local
```

Em `apps/web/.env.local`, para entrar no painel sem criar conta, preencha:

```
DEV_FAKE_SELLER_SLUG=ana-papelaria
DEV_FAKE_ADMIN=1
```

Depois:

```bash
pnpm infra:up       # Postgres e armazenamento (S3) no Docker
pnpm db:migrate
pnpm demo:seed      # loja demo, 41 fontes, 30 capas em temas e 4 pedidos de exemplo
pnpm dev            # site + worker (miniaturas, PDF, rotinas)
```

Abra:

| O quê | Endereço |
|---|---|
| Landing (divulgação, calculadora, preços) | http://localhost:3000 |
| Loja da cliente | http://localhost:3000/ana-papelaria |
| Painel da vendedora | http://localhost:3000/painel |
| Painel admin | http://localhost:3000/admin |
| Termos e Privacidade | http://localhost:3000/termos e /privacidade |

Para testar o celular, abra o mesmo endereço no modo de dispositivo do navegador (F12) ou, na mesma rede Wi-Fi,
use o IP do computador no lugar de `localhost`.

Para testar o cadastro de verdade (sem a vendedora demo), deixe `DEV_FAKE_SELLER_SLUG` vazio, reinicie o
`pnpm dev` e crie uma conta em http://localhost:3000/cadastro. E-mails (recuperar senha) aparecem no terminal.

Para começar do zero: `pnpm infra:down`, `docker volume rm saas-idea_pgdata saas-idea_s3data` e repita os passos.

## Comandos

```bash
pnpm lint            # Biome
pnpm typecheck
pnpm test            # vitest em todos os pacotes (precisa do Postgres e do S3 no ar)
pnpm --filter @capaki/web build
```

Testes de navegador (Playwright) em `apps/web/e2e/*`: cada pasta tem um `playwright.config.ts` com as instruções.

## Estrutura

```
apps/web               Next.js: landing, loja /{slug}, painel /painel, admin /admin, API
apps/worker            tarefas em fila (imagens, .zip, PDF, limpeza, notificações)
packages/print-engine  geometria de impressão em mm, PDF
packages/domain        regras de negócio puras
packages/orders        pedidos, créditos, pagamentos, notificações, LGPD
packages/db            schema Drizzle, migrações, RLS
packages/storage       armazenamento S3/R2
docs/                  especificação, pesquisa, deploy
infra/                 Docker de produção e backup
```
