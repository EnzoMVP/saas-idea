# Passagem de trabalho: integração dos módulos

Estado em 2026-10-27. Seis módulos foram construídos em paralelo por agentes locais, cada um no seu branch (todos no GitHub).
Nenhum foi integrado ao `main` ainda. Este documento é o roteiro da integração.

## Branches

| Branch | Módulo | Estado |
|---|---|---|
| `feat/editor` | CoverEditor (Konva), Preview3D (R3F), fontes, `/painel/loja/fontes`, `/dev/editor` | completo |
| `feat/assets` | upload, worker de imagens, rota de mídia `/m/`, biblioteca de capas, upload da cliente, `syncDesigns` em `@capaki/db/catalog` | quase completo; último commit `wip(assets)` com a UI do upload em lote incompleta |
| `feat/auth-panel` | Better Auth, painel, onboarding, loja, produtos | quase completo; último commit `wip(panel)` (página do produto, grupos de opções, layout padrão) não verificado |
| `feat/orders` | submitOrder, ledger de créditos, painel de pedidos, Mercado Pago, job de PDF, notificações, crons | quase completo; último commit `wip(orders)` (scripts do worker); specs Playwright não escritas |
| `feat/storefront` | loja `/{slug}`, personalização, carrinho, checkout, `/pedido/[token]`, modal do navegador interno | completo, com stubs (abaixo) |
| `feat/landing-admin` | landing com calculadora, `/admin`, `/termos`, `/privacidade`, SEO | completo |

Commits `wip(...)` foram salvos ao interromper o agente: rodar lint/typecheck neles antes de confiar.

## Ordem de integração (`git merge --no-ff` no `main`)

1. `feat/editor`
2. `feat/assets`
3. `feat/auth-panel`
4. `feat/orders`
5. `feat/storefront`: trocar os stubs pelas implementações reais
6. `feat/landing-admin`: trocar o stub de créditos

Depois de cada merge: `pnpm install` (conflito em `pnpm-lock.yaml` → aceitar qualquer lado e reinstalar), `pnpm lint`, `pnpm typecheck`, `pnpm test`.

## Conflitos e ligações conhecidos

- **Stubs do storefront** (marcados `// STUB`):
  - `apps/web/src/lib/storefront/orders-api.ts` re-exporta `apps/web/src/lib/orders/stubs.ts` → apontar para o `submit.ts`/`tracking.ts` reais do `feat/orders`. O storefront supõe que `getOrderByTrackingToken` devolve `{order, items, events}` e `cancelOrderByCustomer` devolve `{ok} | {ok:false, error:"not_found"|"not_cancellable"}`. Se o formato real diferir, ajustar só `apps/web/src/lib/storefront/tracking.ts`.
  - `apps/web/src/components/editor/index.tsx` e `apps/web/src/components/preview3d/index.tsx` → versões reais do `feat/editor`.
  - `apps/web/src/lib/media/index.ts` → versão real do `feat/assets` (o storefront sempre faz `await mediaUrl(key)`).
  - `apps/web/src/lib/fonts/index.ts` → versão real do `feat/editor`.
  - `apps/web/src/lib/storefront/upload.ts` supõe `POST /api/uploads/customer`; conferir com a rota real do `feat/assets`.
  - Checkbox "tenho direito de usar esta imagem" fica na página de personalização; `onUploadBackground` rejeita até marcar. O editor real deve mostrar esse erro.
- **Stub de créditos do admin:** `apps/web/src/lib/admin/credits-stub.ts` → trocar o import em `apps/web/src/app/admin/lojas/[id]/actions.ts` por `@/lib/credits/ledger` (mesma assinatura `adjustCredits(storeId, delta, reason, actorUserId)`) e apagar o stub.
- **`packages/domain/src/savings.ts`** foi criado por `feat/landing-admin` e `feat/orders`. Manter a regra do landing: "o pacote de menor preço total que cobre o mês, senão o maior" (10→30, 100→100, 500→1000). Juntar os testes.
- **Registro de jobs do worker** (`apps/worker/src/jobs/index.ts`): assets e orders adicionam jobs; manter todos.
- **Componentes shadcn** em `apps/web/src/components/ui`: conflitos de "adicionado pelos dois" → manter um.
- **Shadcn `Slider`** precisa de `value` em array (com número renderiza dois polegares).
- **TODOs de ligação:** layout padrão do produto (painel) usando o editor real; chamadas de `syncDesigns` ao mudar produtos/capas; `sendEmail` do Better Auth ligado ao módulo de notificações; `hero-visual.tsx` do landing pode usar o `Preview3D` real; o storefront deve respeitar `stores.status = 'suspended'` (já trata).

## Banco

- Mudanças de schema nos branches (gerar **uma** migração consolidada depois de todos os merges, com `pnpm db:generate`):
  tabelas do Better Auth (`feat/auth-panel`), `fonts.slug`/`fonts.archived_at` (`feat/editor`), `admin_audit_log` com RLS ligado e sem política (`feat/landing-admin`), e o que `feat/assets`/`feat/orders` relatarem no diff de `packages/db/src/schema/`.
- **Pendente:** `store_id` não tem chave estrangeira para `stores` (apagar a loja deixa órfãos). Adicionar `references(() => stores.id, { onDelete: "cascade" })`.
  Atenção: importar `stores` dentro de `_shared.ts` cria ciclo de import (`stores.ts` usa `id()`/`createdAt()` de `_shared.ts`) e quebra o `drizzle-kit`.
  Fazer o helper receber a coluna, ou declarar a FK em cada tabela, ou mover `storeId()` para um arquivo que importe `stores`.
  `fonts.store_id` é nulo (fonte da plataforma), também com cascata.
- `tsx` não carrega `.env`: passar `DATABASE_URL` explícito nos scripts de seed.

## Verificação final

`pnpm lint && pnpm typecheck && pnpm test && pnpm --filter @capaki/web build`, depois os Playwright de cada módulo:
`apps/web/e2e/storefront/playwright.config.ts`, `apps/web/e2e/landing-admin`, e os dos outros branches.
Precisa de Postgres e S3 (`pnpm infra:up` com Docker; sem Docker, um Postgres 18 local e qualquer S3 compatível).

## Decisões pendentes do dono

- Créditos grátis no cadastro (quantos?).
- Nome e domínio da marca (provisório "Capaki", `NEXT_PUBLIC_BRAND_NAME`).
- Validar os presets de tamanho.
- Textos de Termos e Privacidade: campos entre colchetes em `LEGAL_OPERATOR` (`components/marketing/legal-document.tsx`) e a regra de reembolso proposta ("reembolso conforme CDC em até 7 dias da compra se não utilizados; fora disso não reembolsáveis").
