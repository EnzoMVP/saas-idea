# Pesquisa técnica: escolhas de stack

> Data da pesquisa: **2026-10-23**. Versões tiradas do registry npm (`npm view <pkg> time`) com a regra **"versão estável publicada há pelo menos 2 semanas"** (corte: 2026-10-09). Quando a última versão é mais nova que isso, isso aparece como "latest (ainda nova)".
>
> Contexto: SaaS multi-tenant para vendedoras brasileiras de papelaria personalizada (agendas/planners/cadernos wire-o). Já decidido: TypeScript, Next.js App Router + Node, PostgreSQL numa VPS barata (Docker), Cloudflare R2 + Cloudflare na frente. O princípio é **custo mínimo** e uso **mobile-first**.
>
> Limitações desta pesquisa: o MCP **context7 não conectou** (ECONNREFUSED/timeout) e o **github.com/api.github.com estava inacessível** desta máquina. Por isso usei o registry npm (READMEs e código dos tarballs), docs oficiais por WebFetch e WebSearch. Os pontos marcados **[verificar]** não puderam ser confirmados em fonte primária.

---

## Resumo das escolhas

| #   | Item                    | Escolha                                                                           | Versão fixada                                                                                        |
| --- | ----------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 0   | Runtime                 | Node.js LTS "Krypton"                                                             | **24.22.1** (imagem `node:24-trixie-slim`)                                                           |
| 0   | Banco                   | PostgreSQL                                                                        | **18.6** (imagem `postgres:18.6-alpine`)                                                             |
| 0   | TypeScript              | TypeScript 6 (não o 7, ver gotcha)                                                | **6.0.3**                                                                                            |
| 1   | Framework               | Next.js + React                                                                   | **next 16.4.0**, **react/react-dom 19.3.0**                                                          |
| 1   | Monorepo                | pnpm workspaces (sem Turborepo no início)                                         | **pnpm 12.10.1**                                                                                     |
| 2   | ORM/migrations          | Drizzle ORM + drizzle-kit + `pg`                                                  | **drizzle-orm 0.45.4**, **drizzle-kit 0.31.11**, **pg 8.23.1**                                       |
| 3   | Auth                    | Better Auth (plugin admin)                                                        | **better-auth 1.7.7**                                                                                |
| 4   | Fila                    | pg-boss                                                                           | **pg-boss 12.37.1**                                                                                  |
| 5   | Imagem no servidor      | sharp + fallback HEIC com heic-decode                                             | **sharp 0.35.5**, **heic-decode 2.1.0**                                                              |
| 6   | PDF → raster 300 DPI    | poppler `pdftoppm` no container do worker                                         | poppler-utils do Debian trixie                                                                       |
| 7   | Geração de PDF          | PDFKit (+ fontkit para layout compartilhado)                                      | **pdfkit 0.20.2**, **fontkit 2.0.4**                                                                 |
| 8   | ZIP no browser          | zip.js                                                                            | **@zip.js/zip.js 2.23.0**                                                                            |
| 8   | PNG lossless no browser | jSquash oxipng num pool de Web Workers                                            | **@jsquash/oxipng 2.3.0**                                                                            |
| 9   | Upload R2               | Uppy (headless) + @uppy/aws-s3 multipart com URLs pré-assinadas                   | **@uppy/core 6.2.0**, **@uppy/aws-s3 6.2.2**, **@aws-sdk/client-s3 / s3-request-presigner 3.1148.0** |
| 10  | Editor 2D               | Konva + react-konva                                                               | **konva 10.7.1**, **react-konva 19.3.0**                                                             |
| 11  | 3D                      | three + R3F + drei                                                                | **three 0.186.1**, **@react-three/fiber 9.8.1**, **@react-three/drei 10.7.9**                        |
| 12  | Web push                | `web-push` + service worker próprio                                               | **web-push 3.6.7**                                                                                   |
| 13  | E-mail                  | Resend (free tier) atrás de uma interface própria                                 | **resend 6.32.1**                                                                                    |
| 14  | Pagamentos              | Mercado Pago **Assinaturas (preapproval)** + Card Payment Brick + `WebhookSignatureValidator` | **mercadopago 3.6.1**                                                                                |
| 15  | Captcha                 | Cloudflare Turnstile                                                              | **@marsidev/react-turnstile 1.6.1**                                                                  |
| 16  | Testes                  | Vitest + Playwright                                                               | **vitest 5.0.3**, **@playwright/test 1.64.0**                                                        |
| 17  | In-app browser          | Detecção por UA + `intent://` no Android + página "abra no navegador" no iOS      | (sem lib)                                                                                            |

---

## 0. Base: Node, Postgres, TypeScript

- **Node.js 24.22.1 LTS (Krypton)**: é a LTS ativa hoje. O Node 26 vira LTS só no fim de outubro de 2026, então fica para depois. Requisitos que batem: pg-boss pede Node ≥ 22.12, Better Auth ≥ 22.18, Vitest 5 `^22.12 || ^24 || >=26`, sharp ≥ 20.9.
- **PostgreSQL 18.6**: as tags `postgres:18.6` e `18.6-alpine` foram atualizadas em 2026-10-21/22. pg-boss exige PG ≥ 13.
- **TypeScript 6.0.3, não 7.0.2**: o TS 7.0 (compilador nativo em Go, `latest` no npm desde 2026-07-08) **sai sem API programática estável**, prevista só para o 7.1. O `typescript-eslint` 8.72.0 declara peer `typescript >=4.8.4 <6.1.0`. Fique no 6.0.3 e reavalie quando sair o TS 7.1. Se quiser a velocidade do `tsc` 7 no CI, a Microsoft publicou o `@typescript/typescript6` para coexistir **[verificar]**.

---

## 1. Next.js + React + monorepo

**Escolha: `next@16.4.0` + `react@19.3.0` + `react-dom@19.3.0`, monorepo com pnpm workspaces (`pnpm@12.10.1`).**
- O Next 16.4.0 saiu em 2026-10-06 (17 dias). Já existem 16.4.1, 16.4.2 e 16.4.3 (a última de hoje). Sugiro fixar 16.4.0 e subir para o último patch 16.4.x quando ele passar de 2 semanas. Alternativa conservadora: 16.3.8. O React 19.3.1 tem só 9 dias, então use **19.3.0**.
- Novidades do 16.4: Cache Components é a recomendação padrão (ligado no `create-next-app`), APIs de prefetch/navegação, `ensureStatic`, `next upgrade --agent`, bundles menores e React 19.3.
- **Gotchas do Next 16**:
  - `middleware.ts` virou `proxy.ts`.
  - Turbopack é o bundler padrão.
  - `params` e `searchParams` são assíncronos.
  - Server Actions têm limite de corpo de 1 MB (`serverActions.bodySizeLimit`). Uploads devem ir **direto para o R2**, nunca por Server Action.
  - Self-host: use `output: 'standalone'` com `outputFileTracingRoot` apontando para a raiz do monorepo. O cache ISR/"use cache" fica em disco no container, então monte um volume se quiser que sobreviva a deploy.
  - O otimizador de `next/image` usa sharp. Considere `unoptimized` e servir imagens prontas do R2 via Cloudflare para poupar CPU da VPS.
- **Monorepo, escolha pnpm workspaces puro**:
  - Estrutura: `apps/web` (Next), `apps/worker` (Node com pg-boss, sharp, poppler e pdfkit), `packages/db` (schema Drizzle e migrations), `packages/layout` (layout de texto com fontkit, compartilhado entre editor e PDF), `packages/spec` (geometria em mm, tamanhos, wire-o, sangria).
  - **Turborepo (2.11.7) não compensa no início**: com 2 apps e poucos pacotes, `pnpm -r --filter` resolve. O cache remoto da Vercel seria SaaS. Adicione depois se o CI ficar lento (é só um `turbo.json`, não muda a estrutura).
  - Pacotes internos em TS: use `transpilePackages` no Next, ou exports de `.ts` com `"type": "module"`.
  - Para a imagem Docker do worker: `pnpm deploy --filter worker --prod /out`.
  - Fixe a versão com `"packageManager": "pnpm@12.10.1"` (o corepack ainda vem no Node 24). O pnpm 12 saiu em 2026-08-26 e o 11.x continua recebendo patches, caso apareça algum problema.

---

## 2. ORM + migrations com RLS por tenant

**Escolha: Drizzle ORM 0.45.4 + drizzle-kit 0.31.11 + driver `pg` 8.23.1 (node-postgres Pool).**

Por que Drizzle e não Prisma ou Kysely:
- Tem suporte de primeira classe a RLS no schema: `pgPolicy`, `pgRole`, `pgTable.withRLS()` (doc oficial `orm.drizzle.team/docs/rls`). Políticas ficam versionadas e o drizzle-kit gera o SQL.
- SQL transparente, sem engine binária e leve no container.
- `db.transaction()` dá acesso direto à conexão da transação, que é o necessário para `set_config` local.
- O pg-boss tem **adapter para Drizzle**, o que permite criar jobs na mesma transação.
- O Better Auth tem adapter Drizzle (peer `drizzle-orm ^0.45.2 || >=1.0.0-rc.1`).
- Prisma (7.10.x estável, 8.0 em RC) até funciona com RLS via `$extends` + `$transaction`, mas a ergonomia é pior. Kysely (0.29.6) é ótimo, porém não tem migrations com políticas declarativas.
- **Atenção:** o Drizzle 1.0 está em `1.0.0-rc.5`. Comece na 0.45.4 e migre quando o 1.0 for `latest`. A API de "relations v2" muda.

**Padrão de RLS com pool:**
1. Duas roles:
   - `app_owner`: dona das tabelas, roda as migrations.
   - `app_user`: login da aplicação, **NOBYPASSRLS** e não dona.
     Em toda tabela de tenant: `ENABLE` + **`FORCE ROW LEVEL SECURITY`**.
2. Política de exemplo (via `pgPolicy` ou SQL custom):

   ```sql
   USING (store_id = nullif(current_setting('app.current_store_id', true), '')::uuid)
   WITH CHECK (store_id = nullif(current_setting('app.current_store_id', true), '')::uuid)
   ```

   - **Gotcha importante:** depois que uma sessão usou `set_config(..., true)`, ao fim da transação o valor volta como **string vazia `''`, não NULL** (comportamento conhecido do Postgres, threads pgsql-bugs 2023/2024). Sem o `nullif`, o cast `''::uuid` dá erro. O `true` no `current_setting` evita erro quando a variável nunca foi definida.
   - Sem contexto, o resultado é NULL e não casa com nada: o sistema **falha fechado**.
3. Wrapper por request: toda query de tenant passa por uma transação.

   ```ts
   export function withStore<T>(storeId: string, fn: (tx: Tx) => Promise<T>) {
     return db.transaction(async (tx) => {
       await tx.execute(sql`select set_config('app.current_store_id', ${storeId}, true)`);
       return fn(tx);
     });
   }
   ```

   - O `is_local = true` limita o valor à transação, o que é seguro com Pool do `pg` e com PgBouncer em modo _transaction_.
   - **Nunca** use `SET` sem `LOCAL` com pool.
   - Na VPS única não precisa de PgBouncer: um `Pool` com `max` de 10 a 20 por processo basta.
4. **Admin da plataforma:** use uma conexão separada com role `app_admin` (com `BYPASSRLS`) só nas rotas `/admin`, ou uma política adicional `OR current_setting('app.is_platform_admin', true) = 'on'`. Prefira a role separada: o código fica mais explícito.
5. As tabelas do Better Auth e do pg-boss ficam **fora** do RLS de loja: são acessadas pelo backend, e o pg-boss usa schema próprio.
6. Migrations:
   - `drizzle-kit generate` gera SQL versionado no git. Para funções, triggers e grants, use `drizzle-kit generate --custom`.
   - No deploy, aplique com `drizzle-kit migrate` ou com `migrate()` de `drizzle-orm/node-postgres/migrator` num job de release, sempre como `app_owner`.
   - Declare as roles existentes com `pgRole(...).existing()`.

---

## 3. Autenticação

**Escolha: Better Auth 1.7.7** (`better-auth`). A CLI agora é `npx auth@latest`.
- É self-hosted, gratuito (MIT), guarda sessões no próprio Postgres via adapter Drizzle e tem email+senha e Google OAuth nativos.
- **Contexto:** o **Auth.js (NextAuth) passou a ser mantido pelo time do Better Auth** (anúncio de 2025-09-22), que recomenda Better Auth para projetos novos. O Lucia foi descontinuado como lib em 2025 e virou material educativo. Better Auth é o caminho natural.
- **Papéis:**
  - O **plugin `admin`** adiciona `user.role` (`user`/`admin`), ban/unban, impersonação e listagem de usuários. É o "admin da plataforma". O primeiro admin é criado com `npx auth@latest create-admin --email ... --role admin` ou via `adminUserIds`.
  - A **vendedora** é um usuário comum ligado à loja (tenant). Há duas opções: (a) tabela própria `store_members(user_id, store_id, role)`, mais simples; ou (b) o plugin `organization` (organização = loja, com convites e papéis), útil se a loja tiver colaboradores. Em ambos os casos, o `storeId` ativo da sessão alimenta o `withStore()`.
- Integração com Next:
  - `toNextJsHandler(auth)` em `app/api/auth/[...all]/route.ts`.
  - Plugin `nextCookies()` para cookies em Server Actions.
  - `auth.api.getSession({ headers: await headers() })` em RSC/Actions.
- Gotchas:
  - Na 1.7 mudou a config de _joins_. Usuários de Drizzle precisam das relations no schema, geradas com `npx auth@latest generate`. Leia o guia de upgrade 1.7 se pegar exemplos antigos.
  - Configure `sendVerificationEmail` e `sendResetPassword` (via Resend).
  - Ligue o rate limit com storage no banco.
  - **Login com Google não funciona dentro do navegador do Instagram/Facebook** (o Google bloqueia webviews com erro `disallowed_useragent`). Ver item 17.
- Existe também `@better-auth/mcp` 1.7.12 (MCP de docs) **[verificar uso]**.

---

## 4. Fila de jobs só com Postgres

**Escolha: pg-boss 12.37.1.**
- Recursos (README do npm):
  - `SKIP LOCKED` e LISTEN/NOTIFY para baixa latência.
  - **Criar jobs dentro de uma transação existente, com adapters para Drizzle**, Kysely e Prisma.
  - Cron/RRULE.
  - Prioridade, retries com backoff, dead letter com redrive e políticas de fila (singleton, debounce, concorrência).
  - Dependência entre jobs (workflows), pub/sub, OpenTelemetry e CLI de migrations.
  - Dashboard web `@pg-boss/dashboard` (1.12.1).
- Requisitos: Node ≥ 22.12 e PG ≥ 13.
- Comparação com graphile-worker 0.18.0 (Node ≥ 22.18): também é excelente (LISTEN/NOTIFY, crontab, job keys, batch). Mas o pg-boss vence aqui pelo adapter Drizzle transacional, pelo dashboard pronto e por políticas de fila mais ricas. A cadência de releases do pg-boss é alta (vários releases por mês), então **fixe a versão exata**.
- Uso típico: `apps/worker` consome filas como `process-pack` (zip → PNGs, PDF → raster), `render-pdf` (PDF final), `send-email` e `send-push`. O `apps/web` só publica jobs. Defina `teamSize`/concorrência baixa (1 a 2) para jobs pesados (sharp, poppler) para não estourar a RAM da VPS.

---

## 5. Processamento de imagem no servidor (sharp)

**Escolha: sharp 0.35.5** (libvips 8.18.x) com **fallback HEIC via `heic-decode` 2.1.0** (libheif-js WASM) e **prevenção no cliente**.
- **PNG/JPEG:** suportados nos binários prontos. Lista oficial: "JPEG, PNG, Ultra HDR, WebP, AVIF, TIFF, GIF and SVG (input)".
- **HEIC: não está nos binários prontos.** A página de instalação não lista HEIC, e o mantenedor afirma que os binários nunca vão incluir HEVC por questão de patentes. O AVIF funciona porque usa libheif com AV1, mas HEIC (HEVC) falha. Opções:
  1. **Prevenção no cliente (principal):** no `<input type="file">`, use `accept="image/jpeg,image/png"` com **JPEG listado primeiro**. O Safari/iOS transcodifica HEIC para JPEG ao selecionar da galeria (WebKit bug 292350). **Não** inclua `image/heic` no `accept`: no Safari 17+ isso faz até JPEG/PNG virarem HEIC (Apple Dev Forums 743049, WebKit 303803).
  2. **Fallback no worker:** detecte HEIC por magic bytes (`ftypheic`/`ftypmif1`) e decodifique com `heic-decode` (que usa libheif-js 1.23.5, WASM). Ele devolve RGBA cru, que vai para `sharp(raw, { raw: { width, height, channels: 4 } })`, sem perda intermediária de JPEG. É lento e roda em JS síncrono, então use **sempre num job do pg-boss** com concorrência 1. O `heic-convert` 2.1.0 (de 2023) faz o mesmo, mas re-encoda.
  3. Alternativa pesada: compilar o sharp contra uma libvips global com `libheif` + `libde265` (Debian). Isso exige toolchain no build, e o `install` script foi removido na 0.35. Não recomendado.
- **ICC para sRGB:**
  - Por padrão o sharp converte a saída para sRGB usando o perfil embutido na entrada (CMYK com perfil é convertido corretamente).
  - Use `.toColourspace('srgb')` explícito e **`.withIccProfile('srgb')`** para embutir o perfil sRGB na saída.
  - `.keepIccProfile()` só serve se quiser manter o original.
  - Normalize **tudo para sRGB no servidor** antes do PDF: o PDFKit embute JPEG como `DeviceRGB`/`DeviceCMYK` e ignora o ICC do arquivo.
- **DPI:**
  - `metadata()` retorna `density` (pixels por polegada, quando presente; no PNG vem do chunk pHYs convertido), além de `hasProfile`, `icc`, `format` (`heif` para HEIC/AVIF) e agora `mediaType` (0.35).
  - Para gravar DPI na saída: `withDensity()` (novo na 0.35) ou `withMetadata({ density: 300 })`.
  - **Gotcha:** DPI de metadado é só uma etiqueta. O que importa é pixel ÷ tamanho em mm (300 DPI = 11,81 px/mm). Valide pela resolução efetiva.
- Outras mudanças na 0.35: exige Node ≥ 20.9, ESM, `limitInputChannels`, binários carregados de paths estáticos (melhor para bundling) e `toUint8Array`.
- Docker: use imagem **glibc** (Debian `node:24-trixie-slim`), não Alpine. Defina `sharp.concurrency(1)` e `sharp.cache(false)` no worker para controlar RAM e, se possível, `MALLOC_ARENA_MAX=2`.

---

## 6. PDF dentro de pacotes ZIP → raster a 300 DPI

**Escolha: `pdftoppm` (poppler-utils) instalado no container do worker**, chamado via `child_process.execFile`.
- Comando: `pdftoppm -r 300 -png -cropbox in.pdf out/page`. Use `-f N -l N` para página por página, `-scale-to-x/-scale-to-y` para o tamanho exato em px, e `-aa yes -aaVector yes`.
- Vantagens: é nativo (C++), rápido, tem a melhor fidelidade entre as opções gratuitas (fontes embutidas, transparências, CMYK, JPX) e não roda JS na memória do Node.
- Licença: poppler é GPL, mas rodar como **processo separado** não contamina o código.
- Instalação: `apt-get install -y --no-install-recommends poppler-utils` na imagem `node:24-trixie-slim` (+~20 MB).
- Depois do raster, passe o PNG pelo sharp: verifique dimensões, converta para sRGB, `withDensity(300)` e envie ao R2.
- Alternativas descartadas:
  - **mupdf (npm `mupdf` 1.28.1, WASM): licença AGPL-3.0**. Num SaaS fechado isso obriga a abrir o código para os usuários da rede, ou a comprar licença comercial da Artifex. Descartado.
  - **pdfjs-dist 6.4.299 + @napi-rs/canvas 1.0.10:** tudo via npm (Apache/MIT, sem apt), mas é mais lento, consome mais memória a 300 DPI e tem fidelidade inferior (overprint, CMYK, alguns tipos de fonte). Serve se um dia precisar rodar sem apt (serverless).
- Gotchas:
  - Uma página A4 a 300 DPI tem 2480×3508 px, cerca de 35 MB em RGBA. Processe **uma página por vez**.
  - Imponha limite de páginas e de tempo (`timeout` no `execFile`).
  - Rode com usuário sem privilégio: PDFs maliciosos existem.

---

## 7. Geração do PDF de impressão

**Escolha: PDFKit 0.20.2** (MIT, mantido, último release 2026-08-30). Para layout de texto, use **fontkit 2.0.4** compartilhado entre browser e servidor (é a mesma lib que o PDFKit usa internamente).

Confirmado lendo o código do tarball `pdfkit@0.20.2`:
- **JPEG embutido sem recompressão:** grava os bytes originais com `Filter: 'DCTDecode'`. Para PNG sem alpha, os dados IDAT vão com Flate (sem perda). Com alpha, o PDFKit separa em SMask (re-deflate, também sem perda).
- **Fontes TTF/OTF/WOFF/WOFF2 com subsetting via fontkit** (`font.createSubset()`, CFF suportado). Google Fonts (OFL) podem ser embutidas. Baixe os TTF e sirva do seu R2; não dependa da API do Google em runtime.
- **Output intent sRGB:** com `new PDFDocument({ subset: 'PDF/A-2b', pdfVersion: '1.7', ... })`, o PDFKit embute `sRGB_IEC61966_2_1.icc` como `OutputIntent` (`S: GTS_PDFA1`, `OutputConditionIdentifier: 'sRGB IEC61966-2.1'`) e grava os metadados XMP de PDF/A. Isso exige todas as fontes embutidas, então não use as 14 fontes padrão. Para gráficas que pedem PDF/X, o PDFKit não tem modo pronto. Dá para adicionar um `OutputIntent` `GTS_PDFX` manualmente via `doc._root.data` **[verificar com a gráfica]**.
- **Geometria em mm:** a unidade é o ponto (1 pt = 1/72 in), então `pt = mm * 72 / 25.4`. Page size: `size: [w_pt, h_pt]` incluindo sangria.
- **TrimBox/BleedBox:** não há API pública. Defina direto no dicionário da página: `doc.page.dictionary.data.TrimBox = [x0, y0, x1, y1]`, e o mesmo para `BleedBox`. Lembre que a origem do PDF é embaixo à esquerda. Para isso o pdf-lib tem API melhor (`setTrimBox`).
- **Marcas de corte:** desenhe linhas finas (0,25 pt, cor _registration_ ou preto 100%) fora da área de sangria, por exemplo com offset de 3 mm e comprimento de 5 mm.

**Texto idêntico ao preview do browser (recomendação central):**
1. Um único motor de layout no pacote `packages/layout`, usando **fontkit** com os **mesmos arquivos de fonte** no browser e no servidor. Ele quebra linhas, calcula advance widths e kerning (`font.layout(text, features)`) e devolve, para cada linha, a posição da baseline em **mm** e a largura.
2. **No editor (Konva):** desenhe cada linha a partir desse resultado. A opção mais fiel é renderizar os **glifos como paths** (`glyph.path.toFunction()`/`toSVG()`) num `Konva.Shape` customizado, o que dá forma idêntica em qualquer navegador. A alternativa é `Konva.Text` por linha com `FontFace` carregada, aceitando ±1 px de diferença de hinting.
3. **No PDF (PDFKit):** desenhe cada linha com `doc.font(buffer).fontSize(pt).text(linha, x, y, { lineBreak: false, baseline: 'alphabetic', features: [...] })`. Use a **mesma lista de features OpenType** (`kern`, `liga`) que o layout usou. **Não** use a quebra automática do PDFKit. O texto continua vetorial, selecionável e com fonte em subset.
4. Guarde no banco o _resultado do layout_ (linhas, baseline em mm) junto com o input. O PDF não recalcula nada que divirja.

- **Por que não pdf-lib 1.17.1:** o último release é de 2021-11-06 e o projeto está sem manutenção. O fork `@cantoo/pdf-lib` existe, mas é mantido "enquanto eles precisarem". O subsetting de fontes do pdf-lib (via `@pdf-lib/fontkit` 1.1.1, de 2020) tem bugs conhecidos com algumas OTF/CFF, e output intent teria que ser montado na mão. **Uso pontual aceitável:** pós-processar o PDF do PDFKit para TrimBox/BleedBox, ou mesclar PDFs prontos.

---

## 8. ZIP no browser (streaming) + PNG lossless via WASM

**Escolha ZIP: `@zip.js/zip.js` 2.23.0.** (A 2.24.0 tem só 7 dias.)
- `new ZipReader(new BlobReader(file))` lê o **diretório central** com acesso aleatório ao `File` (via `Blob.slice`). Não carrega o ZIP inteiro na memória e extrai entrada por entrada com `entry.getData(new BlobWriter())` ou para um `WritableStream`.
- Suporta Zip64 (pacotes acima de 4 GB) e usa `DecompressionStream` nativo.
- fflate 0.8.3 é ótimo para milhares de arquivos minúsculos, mas o `Unzip` em streaming é sequencial e o `unzip` carrega o buffer todo. Para ~200 PNGs grandes num ZIP de centenas de MB, o zip.js é mais seguro em memória (benchmarks do próprio zip.js no JSR, a confirmar).
- Gotchas:
  - Dentro de um Web Worker, configure `configure({ useWebWorkers: false })` para não criar workers aninhados.
  - Filtre `__MACOSX/` e `.DS_Store`.
  - Nomes com acentos: use `filenameEncoding`/`decodeText` para ZIPs criados no Windows (CP437/CP850).

**Escolha PNG lossless: `@jsquash/oxipng` 2.3.0 (Oxipng em Rust/WASM).**
- Viabilidade com ~200 PNGs de 1900×2600 (≈4,9 MP cada):
  - A estimativa é de ordem de grandeza **[benchmark próprio necessário]**: oxipng WASM em `level` 2 leva cerca de 1 a 4 s por imagem num celular intermediário em thread única. No total, **3 a 12 min no celular** e 1 a 3 min num desktop.
  - É aceitável como etapa em segundo plano com barra de progresso, mas **não pode bloquear o fluxo**.
- Recomendações:
  - Faça um **pool de N Web Workers single-thread**, com `N = min(hardwareConcurrency - 1, 4)` no desktop e 2 no mobile. Isso dá paralelismo **sem** precisar de `SharedArrayBuffer`.
  - **Não** ative o multithread interno do jSquash: ele exige `COOP: same-origin` + `COEP: require-corp`, o que **quebra iframes e popups de terceiros** (Turnstile, Mercado Pago, popup do Google). Se precisar dele, use COEP só na rota do uploader.
  - Use `level: 2` (a doc desaconselha acima de 4) e `optimiseAlpha: false`, o que mantém os pixels idênticos e garante lossless real.
  - Transfira `ArrayBuffer` com _transferables_ e processe em streaming: extrair, otimizar, enviar e liberar. Assim nunca há mais de N imagens na memória.
  - Confira se `pHYs` (DPI) e `iCCP` sobrevivem à otimização **[verificar]**. Leia o DPI **antes** e mande como metadado do upload.
  - Fallback: se o aparelho for fraco (`navigator.deviceMemory <= 4`) ou o usuário não quiser esperar, envie o PNG original e otimize no worker do servidor. O binário nativo do oxipng é multithread e muito mais rápido. O ganho típico do oxipng em PNGs já exportados fica entre 10% e 40%.
- O pacote está parado desde 2024-06, o que é aceitável: é um wrapper fino e estável do oxipng.

---

## 9. Upload direto e retomável para o R2

**Escolha: Uppy headless (`@uppy/core` 6.2.0 + `@uppy/aws-s3` 6.2.2 + `@uppy/react` 6.0.0; opcional `@uppy/golden-retriever` 6.0.0)**, com presign no servidor via `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` 3.1148.0 apontando para `https://<account>.r2.cloudflarestorage.com`, `region: 'auto'`.
- No Uppy 6, o plugin `@uppy/aws-s3` usa **`signRequest(request)`**: o browser pede ao seu backend a assinatura de cada operação S3 (CreateMultipartUpload, UploadPart, ListParts, CompleteMultipartUpload, AbortMultipartUpload).
  - `shouldUseMultipart` vem ligado por padrão para arquivos acima de 100 MiB. Recomendo usar acima de ~20 MiB.
  - `getChunkSize` tem mínimo de 5 MiB e máximo de 10 mil partes.
  - Uploads interrompidos são retomados com ListParts. Com golden-retriever, isso sobrevive a reload da página.
- Por que não tus: exigiria um servidor tusd na VPS, com o tráfego passando pela VPS. O presign manda os bytes **direto ao R2** (sem egress e sem carga na VPS).
- Por que não código próprio: é viável (são ~5 chamadas), mas o Uppy já resolve retry, paralelismo, pause/resume e progresso.
- **Gotchas do R2:**
  - **Todas as partes, exceto a última, precisam ter o mesmo tamanho** (doc de multipart do R2). Use chunk fixo, de 8 a 16 MiB.
  - Configure CORS no bucket com `ExposeHeaders: ["ETag"]` (sem isso o Complete falha), `AllowedHeaders: ["content-type", ...]`, `AllowedMethods: PUT, POST, GET, DELETE` e origem exata, sem barra final. O wrangler e o dashboard usam formatos de JSON diferentes.
  - Se assinar com `ContentType`, o browser precisa mandar o mesmo header.
  - Gere a _object key_ no servidor, prefixada por `stores/<storeId>/...`, e valide a posse no `signRequest`. Nunca aceite a key do cliente.
  - Crie uma lifecycle rule no bucket para **abortar multipart incompletos** depois de 1 a 7 dias. Partes órfãs são cobradas.
  - URLs pré-assinadas funcionam só no endpoint S3 (`r2.cloudflarestorage.com`), não no domínio custom. Para **download** público, use domínio custom com cache do Cloudflare.

---

## 10. Editor 2D da capa

**Escolha: Konva 10.7.1 + react-konva 19.3.0** (peer `react ^19.3.0`, `konva ^10`). As versões 10.9.0 e 19.3.2 têm 8 dias.
- Motivos:
  - Bindings oficiais para React.
  - Eventos de toque e mouse unificados, drag nativo.
  - `Transformer` para redimensionar.
  - Camadas: o fundo fica em cache e só a camada de objetos redesenha.
  - O Fabric.js 7.4.0 é mais "editor de design" (edição de texto inline), mas não tem binding React e redesenha o canvas inteiro.
  - SVG/HTML puro exigiria implementar arrastar, pinça e limites na mão.
- Modelo de dados **em mm**:
  - Cada caixa de texto guarda `{x_mm, y_mm, w_mm, fontId, size_pt, color, align, tarja: {color, radius_mm, padding_mm}}`.
  - O Stage usa `scale = px_por_mm` calculado pelo tamanho da tela, e o export é o próprio modelo em mm, consumido tal qual pelo PDF (item 7).
- Restringir à área segura: use `dragBoundFunc` (clamp do retângulo da caixa dentro do _safe area_) e `boundBoxFunc` no Transformer.
- **Tarja** (fundo arredondado): `Konva.Rect` com `cornerRadius`, dimensionado pelo resultado do layout de texto (largura real das linhas + padding). No PDF, desenhe com `doc.roundedRect`.
- Mobile:
  - **Edição de texto num painel/input HTML fora do canvas**, não com textarea sobreposto: o teclado virtual desloca o canvas.
  - Aumente `anchorSize` e use `padding` no Transformer para facilitar o toque.
  - Use `touch-action: none` no container.
  - Defina `Konva.pixelRatio = Math.min(devicePixelRatio, 2)`.
  - Desabilite rotação se o produto não precisar.
- Fontes: carregue com `FontFace` e `document.fonts.load()` **antes** de desenhar, e redesenhe ao carregar. Com paths do fontkit (item 7), isso nem é necessário.

---

## 11. Preview 3D do caderno wire-o

**Escolha: three 0.186.1 + @react-three/fiber 9.8.1 + @react-three/drei 10.7.9** (+ opcional `@react-spring/three` 10.1.2 para a animação). Peers verificados: R3F 9.8.1 aceita `react >=19 <19.4` e `three >=0.156`; drei exige R3F ^9 e three ≥ 0.159. Use `@types/three` 0.186.0.

**Abordagem paramétrica (sem modelo .glb):**
- **Capas:** `BoxGeometry(w, h, 2mm)` com array de materiais. A face externa leva a textura da capa (frente/verso) e as bordas, cor de papelão.
- **Miolo:** um box ligeiramente menor, com textura de "bloco de páginas" nas bordas.
- **Abertura:** a capa frontal fica dentro de um `group` cujo pivô está na lombada (eixo Y na borda dos furos). Anime `rotation.y` de 0 a cerca de -π com `useFrame` + damping (`THREE.MathUtils.damp`) ou react-spring.
- **Spread interno:** ao abrir, mostre dois `planeGeometry` (verso da capa e primeira página, ou spread de miolo) com a textura do spread gerada no servidor.
- **Wire-o:**
  - Modele **um laço** como `TubeGeometry` ao longo de uma curva custom (um "C" alongado atravessando os furos, ou um "hairpin" duplo para o visual real do wire-o).
  - Replique com **`InstancedMesh`** ao longo da lombada no passo do wire-o: 3:1 = 8,47 mm ou 2:1 = 12,7 mm.
  - Material `MeshStandardMaterial({ color, metalness: 0.7, roughness: 0.35 })` com a cor escolhida.
  - Uma draw call para todos os anéis.
  - No preview, os anéis podem ficar fixos enquanto a capa gira: o olho não percebe.
  - Os furos podem ser uma textura alpha (`alphaTest`) na borda da capa.
- **Referências encontradas:** não achei exemplo open source pronto de "caderno espiral 3D com abertura" (busca no GitHub bloqueada nesta máquina).
  - Há o tutorial "3D Book Slider" do Wawa Sensei (R3F, páginas com SkinnedMesh/bones para curvar a página) **[verificar link]**.
  - Thread do fórum three.js "Animating pages of a book" (discourse.threejs.org/t/28883): sugere animação esquelética de uma página.
  - Docs oficiais de `TubeGeometry` e `InstancedMesh`.
  - Para wire-o, construa do zero (é pouco código).
- **Performance mobile:**
  - `<Canvas dpr={[1, 2]} frameloop="demand">` e chamar `invalidate()` só durante a animação ou interação.
  - `<PerformanceMonitor>` do drei para baixar DPR.
  - Texturas geradas no servidor em **WebP/JPEG de 1024 px (mobile) ou 2048 px (desktop)**, potência de 2 não é obrigatória no WebGL2. Defina `texture.colorSpace = SRGBColorSpace` e `anisotropy` 4.
  - Sem sombras em tempo real: use `<ContactShadows frames={1}>` ou uma sombra assada em textura.
  - Iluminação: `<Environment>` com **HDR self-hosted** ou `Lightformer`s. Os presets do drei baixam de CDN externo, o que é um gotcha.
  - Carregue o 3D com `next/dynamic` + `ssr: false`, só quando o preview estiver visível.
  - Libere texturas (`dispose`) ao trocar de capa.
- **Fallback:**
  - A prop **`fallback`** do `<Canvas>` renderiza um substituto quando não há WebGL (doc R3F).
  - Envolva o canvas em **Error Boundary** para perda de contexto ou crash de driver.
  - Fallback visual: mockup 2D estático (frente/verso) ou uma versão CSS 3D (`transform: rotateY` com `perspective`) da abertura da capa.
  - WebGPU: o three r186 tem `WebGPURenderer` com fallback para WebGL2, e o R3F 9 aceita `gl` assíncrono. **Não precisa** para esta cena; mantenha WebGLRenderer.

---

## 12. Web Push numa PWA instalável

**Escolha: `web-push` 3.6.7 (+ `@types/web-push` 3.6.4) + service worker escrito à mão em `public/sw.js`**, seguindo o guia oficial "Progressive Web Apps" do Next.js (`app/manifest.ts`, VAPID e Server Actions de subscribe/unsubscribe).
- O `web-push` está estável e parado desde 2024. O protocolo (VAPID + aes128gcm) não mudou, então isso não é problema.
- Gere as chaves com `npx web-push generate-vapid-keys`.
- **iOS/iPadOS 16.4+:** push **só** para PWA **adicionada à Tela de Início**, e a permissão precisa ser pedida num **gesto do usuário** (botão "Ativar notificações"). Mostre um tutorial "Compartilhar → Adicionar à Tela de Início" quando detectar iOS Safari fora do modo standalone (`navigator.standalone` / `display-mode: standalone`).
- **Android/Chrome:** funciona no navegador e instalado.
- **Novidade relevante: Declarative Web Push** (Apple, WWDC25). Está no Safari 18.5 (macOS) e na Tela de Início do iOS/iPadOS 18.4+ (fonte secundária). O payload é JSON padronizado (`"web_push": 8030` com `notification: { title, body, navigate }`), exibido **mesmo sem service worker rodar**. Ele é retrocompatível: os outros navegadores entregam o mesmo payload ao SW, que chama `showNotification`. **Recomendação:** mande payload declarativo e mantenha o handler `push` no SW para Chrome/Android.
- Gotchas:
  - Trate respostas 404/410 do endpoint removendo a subscription.
  - Envie pelo worker (pg-boss), com TTL e `urgency`.
  - O SW precisa de `Cache-Control: no-cache` e escopo `/`.
  - O Cloudflare não pode cachear `sw.js`.
  - Serwist (`@serwist/next` 9.5.13) é opcional se quiser cache offline, mas não é necessário para push.

---

## 13. E-mail transacional

**Escolha: Resend (free tier), SDK `resend` 6.32.1**, atrás de uma interface `sendEmail()` própria para trocar de provedor sem refatorar.

| Provedor       | Grátis                                                                                      | Depois                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **Resend**     | 3.000/mês, **100/dia**, 1 domínio                                                           | US$ 20/mês (50 mil)                                                                           |
| **Amazon SES** | Sem free tier permanente: créditos de até US$ 200 para contas novas (plano free de 6 meses) | **US$ 0,10 por 1.000** (+ US$ 0,12/GB de anexos). Exige sair do _sandbox_ (pedido ao suporte) |
| **Brevo**      | 300/dia (~9 mil/mês), sem prazo                                                             | Planos pagos                                                                                  |
- Para volume baixo no começo, o custo é zero em qualquer um. O Resend tem o melhor DX (API simples, React Email, DKIM/SPF guiados, webhooks).
- **Plano de saída:** quando passar de ~100/dia, o **Amazon SES** é de longe o mais barato. Há região `sa-east-1` em São Paulo, mas a região não importa para a entrega. A interface própria torna a troca trivial (SDK `@aws-sdk/client-sesv2` 3.1148.0 ou SMTP via nodemailer).
- Gotchas:
  - Use um subdomínio de envio (`mail.seudominio.com.br`) com SPF, DKIM e **DMARC** (Gmail/Yahoo exigem).
  - Mande e-mail sempre por job na fila, nunca dentro do request.

---

## 14. Mercado Pago: pacotes de crédito com Pix + cartão

**Escolha: SDK oficial `mercadopago` 3.6.1** (Node ≥ 18), **Checkout Pro via Orders API** (`new Order(client).create(...)` → redirecionar para `checkout_url`) e validação de webhook com o **`WebhookSignatureValidator` incluso no SDK**.
- **Mudança importante:** a doc oficial agora marca **Preferences como legado/"não recomendado"**. Ele continua suportado, mas novidades só saem na **Orders API** (`POST /v1/orders`). Para Checkout Pro:
  - `type: "online"`, `processing_mode: "manual"`, mais `external_reference` (ID da sua compra) e `config.online` com `callback_url`, `success_url`, `pending_url`, `failure_url` e `auto_return`.
  - A resposta traz `checkout_url`.
  - Envie o header **`X-Idempotency-Key`** (UUID).
  - Guarde o `order.id`.
  - A doc em PT está em `mercadopago.com.br/developers/pt/docs/checkout-pro-orders/create-order`. Os campos `checkout_url`, `success_url` e `auto_return` foram confirmados nos tipos do SDK 3.6.1.
- **Pix:**
  - O Checkout Pro só mostra Pix se a conta tiver **chave Pix cadastrada** no Mercado Pago.
  - O comprador não precisa de conta MP.
  - Pix tem expiração, e o pagamento fica `pending` até cair. Credite **só no webhook aprovado**.
- **Conta pessoa física (CPF):** funciona. Qualquer conta MP cria aplicação e credenciais em "Suas integrações". As tarifas de Checkout Pro (cartão e Pix) e os limites dependem do perfil: confira na página de tarifas, pois não achei tabela oficial atual de 2026 **[verificar]**. Avalie abrir **MEI** quando o volume crescer (questão fiscal e de limites).
- **Validação do webhook (`x-signature`)**, confirmada no código do SDK 3.6.1:

  ```ts
  import { WebhookSignatureValidator, InvalidWebhookSignatureError } from 'mercadopago';
  WebhookSignatureValidator.validate({
    xSignature: req.headers.get('x-signature'),   // "ts=...,v1=..."
    xRequestId: req.headers.get('x-request-id'),
    dataId: url.searchParams.get('data.id'),     // da QUERY STRING
    secret: process.env.MP_WEBHOOK_SECRET!,
    toleranceSeconds: 300,
  });
  ```

  - O manifesto é `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`, com campos ausentes omitidos. É assinado com HMAC-SHA256 em hex e comparado em tempo constante.
  - **Gotcha:** a doc pede `data.id` **em minúsculas quando alfanumérico**, e IDs de Order costumam ser alfanuméricos maiúsculos. O SDK **não** converte. Passe `dataId?.toLowerCase()` e teste no sandbox **[verificar]**.
  - Notificações de QR Code não são assinadas.
- **Fluxo seguro:**
  1. Valide a assinatura.
  2. Responda 200 rápido.
  3. Enfileire um job.
  4. No job, **consulte a order/pagamento na API** (`Order.get`) e confira status `processed`/aprovado, valor e `external_reference`.
  5. Credite com **idempotência** (unique constraint no ID do pagamento).
- Existe o **MCP oficial do Mercado Pago** (ver seção final).

### 14.1 Assinatura mensal (preapproval + Card Payment Brick)

**Escolha (briefing do dono, 2026-11-11): API de Assinaturas do Mercado Pago, `/preapproval` sem plano
associado, criada já `authorized` com `card_token_id`**, e o cartão digitado no **Card Payment Brick** dentro do
Capricha (sem redirecionar). **Não** usar "Pagamentos automáticos" (exige liberação comercial) nem guardar dados de
cartão. Implementado com `fetch` direto na API REST em `packages/orders/src/subscription/provider.ts` (campos
conferidos nos tipos do SDK `mercadopago` 3.6.1: `PreApprovalRequest`, `PreApprovalResponse`,
`AuthorizedPaymentResponse`). Só cartão de crédito, à vista. O descritor da fatura já está configurado na conta:
não enviar.

- **Criar**: `POST /preapproval` com `reason`, `external_reference` (id da nossa assinatura), `payer_email`,
  `card_token_id`, `back_url`, `status: "authorized"`, `auto_recurring { frequency: 1, frequency_type: "months",
  transaction_amount, currency_id: "BRL", start_date? }`; header `X-Idempotency-Key` = id da nossa assinatura.
  O MP cobra a primeira fatura na hora (ou no `start_date`) e depois todo mês.
- **Alterar**: `PUT /preapproval/{id}` com `card_token_id` (trocar cartão), `auto_recurring { transaction_amount,
  currency_id }` (troca de plano, vale da próxima fatura) ou `status: "cancelled"`.
- **Consultar**: `GET /preapproval/{id}`, `GET /preapproval/search?external_reference=`; faturas
  `GET /authorized_payments/{id}` (`preapproval_id`, `status` processed/recycling/…, `payment { id, status }`,
  `transaction_amount`, `debit_date`) e `GET /authorized_payments/search?preapproval_id=`.
- **Retentativas**: fatura recusada fica `recycling` e o MP tenta de novo; depois de 3 parcelas recusadas cancela a
  assinatura **[verificar no sandbox]**.
- **Subir de plano**: o cartão da assinatura não pode ser cobrado fora do ciclo, então a diferença proporcional é um
  `POST /v1/payments` com um token novo do Brick (`installments: 1`, `external_reference` = id do nosso pagamento,
  `X-Idempotency-Key` = o mesmo id, `notification_url` só em HTTPS) e, aprovado, `PUT /preapproval` com o valor novo.
- **Brick**: `mp.bricks().create("cardPayment", container, { initialization: { amount, payer: { email } },
  customization: { visual: { hidePaymentButton: true }, paymentMethods: { minInstallments: 1, maxInstallments: 1,
  types: { excluded: ["debit_card", "prepaid_card"] } } }, callbacks })`; o nosso botão chama
  `controller.getFormData()` (token, `payment_method_id`, `issuer_id`) e `getAdditionalData()` (`lastFourDigits`).
  Só a `NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY` vai ao navegador.
- **Webhook** (fonte da verdade): tópicos `subscription_preapproval`, `subscription_authorized_payment` e `payment`
  (configurar "Planos e assinaturas" e "Pagamentos" no painel do app). Valida `x-signature`
  (`WebhookSignatureValidator`), grava `webhook_events`, consulta o recurso na API, aplica com idempotência
  (`payments.provider_invoice_id` único), responde rápido. HTTPS obrigatório (Cloudflare Tunnel no desenvolvimento).
- **Segurança**: `MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET` só no `.env` do servidor; credenciais de
  teste em desenvolvimento, de produção só no servidor de produção; nunca logar token do cartão nem Access Token; o
  token do cartão é de uso único e nunca é guardado.
- **[verificar no sandbox]**: o tempo até a primeira fatura aparecer depois do `POST /preapproval` (a tela
  "Processando pagamento…" consulta a cada 15 s); `next_payment_date` depois de um `start_date` futuro; o webhook
  `subscription_authorized_payment` chegando para a primeira fatura.
- Docs: `mercadopago.com.br/developers/pt/docs/subscriptions/integration-configuration/subscription-no-associated-plan`,
  `.../checkout-bricks/card-payment-brick/introduction`, `.../your-integrations/notifications/webhooks`.

---

## 15. Cloudflare Turnstile em Server Action

**Escolha: `@marsidev/react-turnstile` 1.6.1** no cliente + verificação manual no servidor via `fetch`.
- Crie o widget no dashboard com modo **Invisible** (ou "Managed", que quase sempre passa sem interação). É grátis.
- O componente `<Turnstile siteKey=... options={{ action: 'signup', size: 'invisible' }} />` dentro do `<form>` injeta o campo `cf-turnstile-response`.
- Na Server Action:

  ```ts
  const token = formData.get('cf-turnstile-response');
  const ip = (await headers()).get('CF-Connecting-IP') ?? undefined;
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET!, response: String(token), remoteip: ip ?? '' }),
  }).then(r => r.json());
  if (!r.success || r.action !== 'signup' || r.hostname !== 'seudominio.com.br') throw new Error('captcha');
  ```
- Regras do token: vale **300 s**, é de **uso único** (replay retorna `timeout-or-duplicate`) e tem até 2048 caracteres. Use `idempotency_key` se fizer retry. Depois de erro, chame `reset()` no widget.
- Onde usar: cadastro, login, reset de senha e checkout. Com Better Auth, existe o plugin `captcha` com provider Turnstile **[verificar]**, uma alternativa a validar na mão.

---

## 16. Testes

**Escolha: `vitest` 5.0.3 + `@playwright/test` 1.64.0.**
- O Vitest 5 exige Node `^22.12 || ^24 || >=26` e Vite 6, 7 ou 8 (peer). Para testes de componente, use `@vitest/browser-playwright` 5.0.3 (modo browser real) ou `jsdom` 30.1.2.
- O Next 16.4 declara peer opcional `@playwright/test ^1.51.1`.
- Playwright: use os projetos `Mobile Safari` (WebKit + iPhone) e `Pixel 7` (Chromium), já que o mobile é prioridade. Rode `npx playwright install --with-deps chromium webkit`.
- RLS: escreva testes de integração no Vitest contra um Postgres real (container), conectando como `app_user`, para provar que uma loja não lê dados da outra.

---

## 17. Navegador interno do Instagram/Facebook

- **Detecção por User-Agent:** `/Instagram/i`, `/FBAN|FBAV|FB_IAB|FB4A|FBIOS/i` (Facebook/Messenger) e `/Threads/i` **[verificar token atual]**. Faça no servidor (header) e no cliente.
- **Android, escape automático:** redirecione para
  `intent://seudominio.com.br/caminho#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fseudominio.com.br%2Fcaminho;end`
  As fontes divergem: fórum da Meta diz que o webview do Instagram às vezes **não** dispara `intent://`, e fornecedores de 2026 dizem que funciona. **Teste em aparelho real** e mantenha o fallback.
- **iOS:**
  - O esquema `x-safari-https://seudominio.com.br/...` foi muito usado (2023 a 2025), mostra um diálogo "Sair do Instagram?" e **não tem garantia em 2026**. As fontes conflitam e o Instagram não oferece opção de desligar o webview no iOS.
  - **Recomendação:** tente `x-safari-https://` num botão (nunca em redirect automático) e mostre sempre uma **página/banner de instrução**: "Toque em ⋯ → Abrir no navegador", com botão "Copiar link".
- **Por que isso importa aqui:**
  - **Login com Google falha no webview** (`disallowed_useragent`).
  - Instalar PWA e receber push só funciona no navegador real.
  - Uploads grandes e Web Workers pesados são menos confiáveis no webview.
  - Ação: nas telas de login e cadastro, quando detectar in-app, esconda o botão Google e mostre o banner.

---

## Skills e MCP servers úteis para Claude Code (não instalados)

| Ferramenta                                             | Para quê                                                  | Comando                                                                                                                                                                                 |
| ------------------------------------------------------ | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Playwright MCP** (`@playwright/mcp` 0.0.83)          | Dirigir o browser e testar fluxos mobile                  | `claude mcp add playwright -- npx -y @playwright/mcp@0.0.83`                                                                                                                            |
| **Chrome DevTools MCP** (`chrome-devtools-mcp` 1.12.0) | Performance, console e rede                               | `claude mcp add chrome-devtools -- npx -y chrome-devtools-mcp@latest`                                                                                                                   |
| **Next.js DevTools MCP** (`next-devtools-mcp` 0.4.0)   | Erros e rotas do dev server do Next 16                    | `claude mcp add next-devtools -- npx -y next-devtools-mcp@latest`                                                                                                                       |
| **Context7** (`@upstash/context7-mcp` 4.4.4)           | Docs atualizadas de libs (estava fora do ar nesta sessão) | `claude mcp add --transport http context7 https://mcp.context7.com/mcp`                                                                                                                 |
| **Mercado Pago MCP** (oficial)                         | Docs e ferramentas de integração MP                       | `claude mcp add --transport http mercadopago https://mcp.mercadopago.com/mcp` (depois `/mcp` para autenticar)                                                                           |
| **Better Auth MCP** (`@better-auth/mcp` 1.7.12)        | Docs do Better Auth **[verificar comando]**               | `claude mcp add better-auth -- npx -y @better-auth/mcp@1.7.12`                                                                                                                          |
| **Three.js skills** (CloudAI-X/threejs-skills)         | Skills de geometry, materials e animation para three.js   | `npx -y skills add cloudai-x/threejs-skills --skill threejs-geometry --agent claude-code` (repita para `threejs-materials`, `threejs-animation`, `threejs-fundamentals`)**[verificar]** |
| **Cloudflare** (docs/bindings MCP)                     | R2, Turnstile, DNS                                        | Ver `developers.cloudflare.com/agents/model-context-protocol/` **[verificar URL]**                                                                                                      |

---

## Fontes principais consultadas

- Registry npm: versões e datas (`npm view ... time`), READMEs (pg-boss, graphile-worker, pdfkit, @jsquash/oxipng, mercadopago) e **código dos tarballs** de `pdfkit@0.20.2` (DCTDecode, OutputIntent sRGB, subset) e `mercadopago@3.6.1` (`WebhookSignatureValidator`, tipos de Order).
- nodejs.org/dist/index.json (LTS) e Docker Hub (`postgres` tags).
- sharp: https://sharp.pixelplumbing.com/install, /api-input, /changelog/v0.35.0
- Drizzle RLS: https://orm.drizzle.team/docs/rls
- Postgres GUC '' vs NULL: https://www.postgresql.org/message-id/392925.1673397546%40sss.pgh.pa.us
- Better Auth: https://better-auth.com/blog/1-7, https://better-auth.com/docs/plugins/admin, https://www.better-auth.com/blog/authjs-joins-better-auth
- Next.js 16.4: https://github.com/vercel/next.js/releases/tag/v16.4.0 (via releases.sh)
- TypeScript 7: https://visualstudiomagazine.com/articles/2026/07/08/typescript-7-arrives-to-rock-vs-code-with-go-powered-speed.aspx, https://infoq.com/news/2026/08/typescript-7-released/
- Uppy AWS S3: https://uppy.io/docs/aws-s3/
- R2 multipart/CORS: https://developers.cloudflare.com/r2/objects/multipart-objects, https://developers.cloudflare.com/r2/buckets/cors
- Turnstile: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- Mercado Pago: https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/create-order, https://www.mercadopago.com.br/developers/en/reference/online-payments/checkout-pro-orders/overview.md, https://mercadopago.com.br/developers/en/docs/your-integrations/notifications/webhooks
- SES pricing: https://aws.amazon.com/ses/pricing/
- Safari HEIC/accept: https://bugs.webkit.org/show_bug.cgi?id=292350, https://developer.apple.com/forums/thread/743049
- Declarative Web Push: https://developer.apple.com/videos/play/wwdc2025/235/
- R3F Canvas fallback: https://r3f.docs.pmnd.rs/api/canvas
- mupdf AGPL: `npm view mupdf license` → AGPL-3.0-or-later
