# Passagem de trabalho

Estado em 2026-10-27. O MVP da especificação está implementado e integrado no branch `claude/friendly-edison-p9rqic`
([PR #1](https://github.com/EnzoMVP/saas-idea/pull/1) para o `main`). Como rodar: `README.md`.

## O que foi feito

1. **Integração dos seis módulos** (`feat/editor`, `feat/assets`, `feat/auth-panel`, `feat/orders`,
   `feat/storefront`, `feat/landing-admin`) com `git merge --no-ff`. Commits wip terminados, stubs trocados pelas
   implementações reais, FK `store_id → stores` com cascata, migração `0001_integracao_modulos.sql`.
2. **Lacunas da especificação fechadas:**
   - §6.6 textos próprios por modelo pronto (`/painel/capas/[id]/modelos/[designId]`) e layout padrão do produto
     com o editor real.
   - §6.1 PWA instalável (`app/manifest.ts`, ícones em `/pwa-icon/[size]`).
   - §7 LGPD: `/painel/conta` (exportar pedidos em CSV, apagar dados da cliente por pedido ou por WhatsApp,
     encerrar conta com 30 dias para reabrir), tarefa diária `cron.delete-closed-stores` que apaga arquivos no
     armazenamento, a loja e a usuária; registros de compra de créditos guardados 5 anos em `archived_payments`.
     Migração `0002_encerramento_conta.sql`.
   - Correção de item do pedido com o editor real.
3. **Bugs achados na verificação ponta a ponta e corrigidos:** envio do .zip pelo celular (CORS sem `ETag`), duas
   caixas de "tenho direito de usar esta imagem", editor recusando HEIC, imagens da loja demo em SVG (404 na rota
   `/m`), ordem do extrato de créditos na mesma transação, `<main>` aninhado, slugs que escondiam rotas do app,
   barra de salvar atrás das abas no celular.
4. **Testes Playwright novos/atualizados:** pedidos e créditos (`e2e/orders`), loja (`e2e/storefront`).
5. `pnpm demo:seed` monta a demonstração inteira; `S3_PUBLIC_ENDPOINT` (opcional) para URLs assinadas quando o
   navegador não alcança o endereço interno do armazenamento.

## Verificação (Node 22, Postgres 16 local, S3 emulado com moto; Docker Hub bloqueado no ambiente)

| Verificação | Resultado |
|---|---|
| `pnpm lint`, `pnpm typecheck`, `pnpm --filter @capaki/web build` | passam |
| `pnpm test` | domain 77, storage 4, print-engine 103, db 15, orders 46, web 177, worker 25 |
| Playwright | landing-admin 24, storefront 18, editor 10, orders 20, auth-panel 2 (todos passam) |
| À mão | envio de capas pelo navegador e .zip pelo celular, PDF do pedido (conferido visualmente), apagar PDF e imagem da cliente na entrega, cancelar e corrigir com foto própria, encerrar e reabrir conta |
| CI do PR | verde |

## Não verificado

- **Turnstile** (captcha do checkout): a Cloudflare é bloqueada no ambiente; os testes rodaram com as chaves
  vazias (fora de produção o servidor aceita sem captcha). Conferir com as chaves de teste no computador local.
- **SeaweedFS** do `docker-compose.yml`: os testes usaram outro emulador. Se o SeaweedFS recusar a regra de CORS,
  `ensureBucket()` só avisa no log e o envio do .zip pelo celular falha no desenvolvimento.
- Mercado Pago real (só a compra simulada), push e e-mail reais, CSV aberto num Excel de verdade.

## Pendências

- Lançamento: VPS, domínio, Cloudflare, bucket R2 com a regra de `docs/deploy-r2-cors.md`, contas e chaves
  (Mercado Pago com webhook, Resend, VAPID, Google OAuth, Turnstile), `BETTER_AUTH_SECRET` forte. Ver
  `docs/deploy.md`.
- Logs de acesso por 6 meses (Marco Civil), prometidos na Política de Privacidade: não existe tabela própria.
- Admin não mostra a loja como "Encerrada" (só tira da contagem de ativas).
- Pequenos: `apps/worker/scripts/seed-orders.ts` cria capas sem miniatura; miniaturas de pedido usam URL assinada
  em vez da rota `/m`; várias páginas do painel somam `px-4` ao `px-4` do layout (margem dupla a 360px);
  `components/marketing/hero-visual.tsx` não usa o `Preview3D`.

## Decisões pendentes do dono

- Créditos grátis no cadastro (quantos?).
- Nome e domínio da marca (provisório "Capaki", `NEXT_PUBLIC_BRAND_NAME`).
- Validar os presets de tamanho com fornecedores.
- Textos de Termos e Privacidade: campos entre colchetes em `LEGAL_OPERATOR`
  (`components/marketing/legal-document.tsx`) e a regra de reembolso proposta.
- Encerramento de conta: o painel segue utilizável nos 30 dias; pedidos pendentes não são cancelados ao encerrar
  (expiram em 7 dias); o link de acompanhamento da cliente funciona até a loja ser apagada.
