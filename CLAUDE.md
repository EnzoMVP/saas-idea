# Capaki (nome provisório)

SaaS for Brazilian personalized-stationery sellers: each seller gets a store at `/{slug}`; customers
customize a product (cover art + text boxes + options) and the seller receives a print-ready PDF.

**Source of truth: `docs/ESPECIFICACAO.md`.** Read the sections relevant to your task before coding.
Never silently change a business rule — if code must diverge, update the spec in the same commit.
Library choices and gotchas: `docs/pesquisa-tecnica.md`.

## Layout

```
apps/web            Next.js 16 (App Router): landing, storefront /{slug}, seller panel /painel, admin /admin, API
apps/worker         Node worker: pg-boss jobs (image processing, zip import, PDF render, cleanup, expiry, notifications)
packages/print-engine  Pure TS print geometry (mm), cover-fit, DPI, text layout, imposition, PDF composition
packages/domain     Pure TS business rules: order states, credits, packs, slugs
packages/db         Drizzle schema, migrations, RLS policies, tenant-scoped client
docs/               Spec, research, ADRs
infra/              Local dev infra config; production deploy files
```

## Commands

```
pnpm install
pnpm infra:up          # Postgres :5432 (app/app) + SeaweedFS S3 :8333 (devaccess/devsecret123)
pnpm db:migrate
pnpm dev               # web + worker
pnpm test              # vitest in every package
pnpm typecheck
pnpm lint              # biome
```

## Conventions

- Code, identifiers, DB names: **English**. Every user-facing string: **Brazilian Portuguese**.
  Domain glossary PT→EN is in spec §2 — use those names.
- **All print measurements are millimetres** (`Mm`). Convert to px/pt only at render edges.
  Browser preview and server PDF must share `@capaki/print-engine` geometry and font metrics; a mismatch is a critical bug.
- Multi-tenancy: every store-owned row has `store_id`; queries run through the tenant-scoped helper in
  `@capaki/db` (sets RLS context). Never query store data without it. Original files are never sent to the browser.
- Money in integer cents (`priceCents`). Credits are integers. Every credit movement is a ledger entry.
- Mobile first: every screen must work at 360px width with touch.
- Lowest cost: no paid SaaS dependency unless the spec says so (Mercado Pago, Cloudflare R2).
- Next.js 16 has breaking changes vs. training data: read `apps/web/node_modules/next/dist/docs/` before using an API.
- Tests: pure packages need unit tests (vitest) for every rule; print geometry needs exhaustive numeric tests.
- Match surrounding code style; Biome is the formatter/linter (`pnpm lint`).

## Git workflow

- `main` is the integration branch. Feature work happens on `feat/<area>` branches, usually in git worktrees.
- Commit small, coherent steps with conventional messages (`feat(print-engine): ...`).
- Parallel agents: each works in its own worktree and only inside the directories it owns (stated in its task).
  Shared contracts (`packages/*/src/types.ts`, `packages/db/src/schema/*`) change only with a note in the final report.
- Each worktree uses its own database: `DATABASE_URL=postgres://app:app@localhost:5432/<branch_slug>`
  (create it with `createdb` via `docker compose exec postgres createdb -U app <name>`).
