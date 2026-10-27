# Passagem de trabalho: integração dos módulos

Estado em 2026-10-27, depois da integração. Os seis módulos (`feat/editor`, `feat/assets`, `feat/auth-panel`,
`feat/orders`, `feat/storefront`, `feat/landing-admin`) foram mergeados com `git merge --no-ff`, nessa ordem, no
branch `claude/friendly-edison-p9rqic` (partindo do `main` em `ff67cdb`, que já tinha o `feat/editor`).
**Falta levar esse branch para o `main`** (PR ou fast-forward): a sessão de integração só podia fazer push nele.

## O que foi feito na integração

- **Conflitos:** só `package.json` (dependências dos dois lados), `pnpm-lock.yaml` (regenerado com `pnpm install`),
  registro de jobs do worker (todos mantidos), `schema/index.ts` (admin + auth) e `packages/domain/src/savings.ts`
  (regra do landing mantida: "pacote de menor preço total que cobre o mês, senão o maior"; testes juntos em
  `savings.test.ts`; a tela de créditos usa `packMonths` e as constantes `SAVINGS_*`).
- **Commits wip terminados:**
  - `wip(assets)`: páginas `/painel/capas` (abas capas, contracapas, temas, destaques), `/painel/capas/enviar`
    (`components/cover-library/upload-wizard.tsx`: computador abre o .zip no navegador, confere DPI, oxipng e envio
    paralelo; celular manda o .zip inteiro em partes com aviso de dados móveis), `/painel/capas/importacoes/[id]` e
    `/painel/capas/[id]` (DPI por tamanho e enquadramento manual).
  - `wip(panel)`: editor do layout padrão (`/painel/produtos/[id]/layout`) com o `CoverEditor` real; salva
    `products.default_text_layout` validado com `textBoxSchema` de `@capaki/orders`.
  - `wip(orders)`: `apps/worker/scripts/` entrou no typecheck e o seed de pedidos compila.
- **Stubs trocados:** storefront (pedidos, editor, 3D, mídia, fontes, upload da cliente), créditos do admin, correção de
  item do pedido (agora com o `CoverEditor`). O `TrackedOrder` real ganhou `storeId` e `printSpec` do item.
- **Ligações:** `syncDesigns` ao criar/arquivar/reativar produto; `sendEmail` do Better Auth pelo módulo de
  notificações; editor aceita HEIC e mostra o erro do envio (inclusive "tenho direito de usar esta imagem").
- **Banco:** FK `store_id → stores(id) on delete cascade` em todas as tabelas de loja, `fonts.store_id` (nulo) e
  `admin_audit_log`. `storeId()` em `_shared.ts` agora recebe a coluna: `storeId(() => stores.id)` (evita o ciclo de
  import). Migração consolidada: `packages/db/drizzle/0001_integracao_modulos.sql`.
- Specs Playwright do auth-panel renomeadas para `.e2e.ts` (o vitest pegava `*.spec.ts`).

## Verificação (2026-10-27, Node 22, Postgres 16 local, sem S3)

| Verificação | Resultado |
|---|---|
| `pnpm lint`, `pnpm typecheck` | passam |
| `pnpm test` | passam domain (68), print-engine (103), db (15), orders (23), web (166), worker 18 de 19 |
| `packages/storage` e 2 testes do worker (`assets.integration`, `orders-render`) | **não verificados**: precisam de S3 em :8333 |
| `pnpm --filter @capaki/web build` | passa |
| Playwright `e2e/landing-admin` | 24/24 |
| Playwright `e2e/auth-panel` | 2/2 (servidor com `BETTER_AUTH_URL` igual à porta do teste) |
| Playwright `e2e/editor` | 8/10; os 2 que falham precisam das fontes da plataforma (`pnpm db:seed-fonts`, que grava no S3) |
| Playwright `e2e/storefront` | **não rodado**: precisa das capas do dev-seed no S3 |
| Cascata da FK | conferida à mão (apagar a loja apaga produtos, tamanhos, grupos e opções) |

O Docker Hub recusou as imagens (429), então não houve `pnpm infra:up`; o Postgres usado foi o 16 local
(o compose usa o 18). Rodar tudo de novo com `pnpm infra:up` antes de publicar.

## Pendências

- **Rodar com S3:** `pnpm test` completo, `pnpm db:seed-fonts`, Playwright do editor e do storefront, upload real de
  capas (navegador e .zip pelo celular) e da imagem da cliente, PDF do pedido no worker.
- **Specs Playwright do módulo de pedidos** não foram escritas (painel de pedidos, créditos, Mercado Pago simulado).
- **Arquivos no S3 ao apagar uma loja:** a cascata limpa só o banco; capas, PDFs e fontes da loja ficam no bucket.
- `components/marketing/hero-visual.tsx` ainda usa a ilustração própria (TODO opcional: trocar pelo `Preview3D`).
- `tsx` não carrega `.env`: passar `DATABASE_URL` explícito nos scripts de seed.
- Playwright: a versão do projeto (1.64) não acha o Chromium pré-instalado em alguns ambientes; usar
  `launchOptions.executablePath` ou `pnpm exec playwright install`.

## Decisões pendentes do dono

- Créditos grátis no cadastro (quantos?).
- Nome e domínio da marca (provisório "Capaki", `NEXT_PUBLIC_BRAND_NAME`).
- Validar os presets de tamanho.
- Textos de Termos e Privacidade: campos entre colchetes em `LEGAL_OPERATOR` (`components/marketing/legal-document.tsx`)
  e a regra de reembolso proposta ("reembolso conforme CDC em até 7 dias da compra se não utilizados; fora disso não
  reembolsáveis").
