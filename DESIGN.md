---
name: Capricha
description: Loja de papelaria personalizada; a cliente monta o produto, a vendedora só imprime.
colors:
  primary: "oklch(0.56 0.155 12)"
  primary-foreground: "oklch(0.99 0.01 15)"
  ring: "oklch(0.68 0.13 12)"
  rose-deep: "oklch(0.45 0.13 10)"
  blush: "oklch(0.9 0.05 15)"
  accent: "oklch(0.93 0.045 18)"
  accent-foreground: "oklch(0.32 0.08 15)"
  sage: "oklch(0.78 0.055 150)"
  sage-deep: "oklch(0.45 0.06 155)"
  butter: "oklch(0.92 0.085 92)"
  sky: "oklch(0.86 0.05 235)"
  ink: "oklch(0.22 0.03 15)"
  foreground: "oklch(0.25 0.035 15)"
  muted-foreground: "oklch(0.47 0.03 25)"
  background: "oklch(0.985 0.011 75)"
  card: "oklch(0.997 0.005 75)"
  paper: "oklch(0.975 0.018 80)"
  muted: "oklch(0.955 0.016 65)"
  secondary: "oklch(0.95 0.025 30)"
  border: "oklch(0.895 0.02 50)"
  input: "oklch(0.87 0.025 45)"
  wire: "oklch(0.72 0.02 80)"
typography:
  display:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "clamp(2.6rem, 6vw, 4.1rem)"
    fontWeight: 500
    lineHeight: 1.02
    letterSpacing: "-0.02em"
    fontVariation: "\"SOFT\" 60"
  headline:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "2.25rem"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.02em"
    fontVariation: "\"SOFT\" 60"
  title:
    fontFamily: "Cormorant Garamond, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  body-lead:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0.18em"
rounded:
  sm: "0.5rem"
  md: "0.75rem"
  lg: "1rem"
  xl: "1.5rem"
  sheet: "2rem"
  pill: "9999px"
spacing:
  gutter: "1rem"
  gutter-sm: "1.5rem"
  card: "1.25rem"
  card-lg: "2rem"
  section: "4rem"
  section-lg: "6rem"
  container: "72rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.pill}"
    padding: "0 1.25rem"
    height: "2.75rem"
  button-primary-lg:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.pill}"
    padding: "0 1.75rem"
    height: "3.25rem"
  button-outline:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.pill}"
    padding: "0 1.25rem"
    height: "2.75rem"
  button-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    padding: "0 1.25rem"
    height: "2.75rem"
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.lg}"
    padding: "{spacing.card}"
  card-sheet:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.sheet}"
    padding: "{spacing.card-lg}"
  card-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.xl}"
    padding: "{spacing.card-lg}"
  sticker-savings:
    backgroundColor: "{colors.sage}"
    textColor: "{colors.sage-deep}"
    rounded: "{rounded.lg}"
    padding: "0.375rem 0.75rem"
  sticker-highlight:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.pill}"
    padding: "0.375rem 1rem"
  input:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.md}"
    height: "2.75rem"
---

# Design System: Capricha

## Overview

**Creative North Star: "A Mesa da Papelaria"**

A Capricha parece a bancada de quem faz papelaria personalizada: papel creme, fita washi colando os
avisos, espiral de caderno, adesivos coloridos marcando o que importa. É artesanal sem ser bagunçado.
A mesa está organizada, tudo à mão, pronto para imprimir. A interface é a mesa; o produto da
vendedora (a capa, a agenda) é o que brilha em cima dela.

O sistema é **divertido e colorido** nos detalhes e **sério no essencial**. Cor e ornamento moram em
adesivos, etiquetas, ilustrações e destaques; textos, preços e medidas ficam limpos e legíveis. Na
landing (persuadir) a mesa aparece inteira: textura de papel, washi, caderno que folheia. No painel,
na loja e no admin (operar) a mesma mesa fica arrumada para o trabalho: as mesmas cores e formas, com
menos ornamento e mais densidade.

O visual **nunca** deve parecer SaaS genérico (gradiente roxo-azul, Inter em tudo, cartões cinza de
dashboard) nem software de gráfica (réguas, CMYK, jargão técnico na frente). Termos de impressão
aparecem só como benefício explicado ("PDF no gabarito certo"), nunca como estética.

**Key Characteristics:**
- Fundo de papel creme quente, nunca branco puro nem cinza.
- Rosa Framboesa como única cor de ação; cores de apoio (sálvia, manteiga, céu, blush) como adesivos.
- Cormorant Garamond (itálico de assinatura) nos títulos; Plus Jakarta Sans para todo o resto.
- Botões em pílula; cartões com cantos generosos e sombras de papel apoiado.
- Objetos de papelaria como linguagem: washi, espiral, pauta, capa de agenda.

## Identidade Capricha

- **Assinatura (logo):** "Capricha" em Cormorant Garamond SemiBold Itálico, Framboesa `#BD455C`, sobre
  creme `#FDF0EB` (principal) ou branco. Componente `Logo`/`BrandMark`; em imagem (OG), curvas em
  `lib/brand-assets.ts`.
- **Ícone:** caderno Framboesa com arame Escuro `#301A1C`, o "C" em Dancing Script Bold creme, brilho
  rosa e marcador escuro saindo por baixo (`BrandIcon`, PWA, apple-icon). Favicon: só o "C" na capa
  Framboesa sobre creme (`app/icon.svg`).
- **Cores da marca:** Framboesa `#BD455C` · Creme `#FDF0EB` · Rosa `#E0A1A8` · Escuro `#301A1C`.
- Dancing Script aparece **só** no "C" do ícone (em curvas), nunca como fonte de texto.

## Colors

Paleta quente de papelaria: papel creme, tinta vinho quase preta, um rosa de fruta para agir e
pastéis de adesivo para marcar.

### Primary
- **Rosa Framboesa** (`primary`): a única cor de ação. Botões principais, links de destaque, palavra
  em itálico do título, o pacote em destaque. Texto sobre ela usa **Branco Pétala**
  (`primary-foreground`).
- **Framboesa Escura** (`rose-deep`): texto rosa sobre fundo claro quando o Rosa Framboesa não tem
  contraste suficiente.
- **Anel de Foco** (`ring`): contorno de foco de teclado, sempre visível.

### Secondary
- **Sálvia** (`sage`) e **Sálvia Profunda** (`sage-deep`): confirmação e economia. Ícones de check,
  adesivo "Economize X%", etapas concluídas. Sálvia Profunda é o texto sobre Sálvia.

### Tertiary
- **Blush** (`blush`) e **Rosa Chá** (`accent` / `accent-foreground`): fundos de ícone, faixas
  suaves, washi, ênfase sobre fundo escuro (palavra itálica sobre Tinta).
- **Manteiga** (`butter`) e **Céu** (`sky`): cores de capa e ilustração; adesivos secundários.

### Neutral
- **Tinta** (`ink`): superfícies escuras pequenas, no máximo duas por página: a capa do caderno
  e o cartão do pacote em destaque (mais a moldura do celular nas ilustrações). Nunca uma seção
  inteira. Texto sobre ela usa **Papel** (`paper`).
- **Tinta de Escrever** (`foreground`): texto principal.
- **Grafite Rosado** (`muted-foreground`): texto secundário, legendas.
- **Papel Creme** (`background`): fundo de página.
- **Folha** (`card`): superfícies de cartão, um tom acima do fundo.
- **Papel** (`paper`), **Papel Kraft Claro** (`muted`), **Rosa Papel** (`secondary`): faixas e
  fundos alternativos.
- **Borda de Papel** (`border`) e **Borda de Campo** (`input`): bordas quentes, nunca cinza neutro.
- **Arame** (`wire`): espiral e detalhes metálicos de ilustração.

### Named Rules
**The One Raspberry Rule.** Só o Rosa Framboesa chama para a ação. Nenhuma outra cor vira botão
principal; se tudo é rosa, nada é ação.

**The Warm Neutral Rule.** Neutros sempre puxam para o quente (matiz 15–80). Cinza puro
(`oklch(x 0 0)`) não entra em fundo, borda nem texto.

**The Sticker Color Rule.** Sálvia, Manteiga, Céu e Blush aparecem como adesivos, etiquetas e
ilustrações, nunca como fundo de seção inteira nem como cor de texto corrido.

## Typography

**Display Font:** Cormorant Garamond 600 (fallback Georgia, serif) — a mesma fonte da assinatura Capricha
**Body Font:** Plus Jakarta Sans (fallback system-ui, sans-serif)

**Character:** Uma serifa macia, com itálico de caligrafia, faz o papel da letra bonita da capa;
uma sem serifa amigável e geométrica cuida da leitura e dos números.

### Hierarchy
- **Display** (500, 2.6rem → 4.1rem, 1.02): só o título do hero. Uma palavra ou frase em itálico Rosa
  Framboesa, às vezes com sublinhado "à mão".
- **Headline** (500, 1.875rem → 2.25rem, 1.1): título de cada seção.
- **Title** (500, 1.25rem → 1.5rem, 1.2): título de cartão e de passo.
- **Body** (400, 1rem, 1.6): texto corrido, até ~65ch.
- **Body Lead** (400, 1.125rem, 1.6): subtítulo do hero e das seções.
- **Label** (600, 0.75rem, tracking 0.18em, MAIÚSCULAS): selos e rótulos curtos ("VOCÊ GANHA",
  "ECONOMIZE"). Nunca sobretítulo de seção.
- **Preço e números:** Plus Jakarta Sans 700, `tabular-nums`; números grandes de impacto (horas
  economizadas, desconto) podem usar Cormorant Garamond.

### Named Rules
**The Serif Speaks, Sans Works Rule.** Cormorant Garamond é para dizer (títulos, números de impacto); Plus
Jakarta Sans é para trabalhar (texto, rótulos, formulários, tabelas). No painel, Cormorant Garamond só em
títulos de página.

**The One Italic Rule.** No máximo uma palavra ou frase em itálico colorido por título.

## Layout

Coluna central de até 72rem com respiro de 1rem no celular e 1.5rem a partir de 640px. Seções com
4rem de respiro vertical no celular e 6rem a partir de 640px. Pensado primeiro para 360px: tudo
empilha em uma coluna, e as grades abrem para 2 colunas em 640px e 3 a 4 em 1024px. O hero divide em
texto + objeto a partir de 1024px.

Ritmo: seções claras de papel creme; o contraste vem de uma faixa Papel com bordas (seção "Para a
cliente") e dos dois usos pequenos de Tinta, nunca de uma seção escura inteira.
Seções de interação (calculadora, CTA final) ficam dentro de uma folha grande de cantos de 2rem.

**The Thumb Rule.** Todo alvo de toque tem pelo menos 44px de altura; o CTA principal ocupa a
largura toda no celular.

## Elevation & Depth

Profundidade de papel sobre a mesa: sombras longas, quentes e muito difusas, deslocadas para baixo,
como uma folha apoiada. Nada de sombra cinza curta de "card de dashboard". Superfícies simples ficam
planas, só com borda quente; a sombra aparece em objetos que se destacam (folhas, pacote em destaque,
botão principal).

### Shadow Vocabulary
- **Folha apoiada** (`box-shadow: 0 30px 60px -40px oklch(0.3 0.06 15 / 0.5)`): folhas grandes
  (calculadora, caderno, card do hero).
- **Folha em destaque** (`box-shadow: 0 40px 80px -30px oklch(0.3 0.08 15 / 0.7)`): o item que deve
  ganhar a escolha (pacote Popular).
- **Brilho de ação** (`box-shadow: 0 6px 20px -8px var(--primary)`): botão principal e adesivo de
  destaque.
- **Fita** (`box-shadow: 0 1px 2px oklch(0.3 0.05 15 / 0.12)`): washi e adesivos pequenos.
- **Linha de base** (`box-shadow: 0 1px 0 oklch(0.3 0.05 15 / 0.04)`): cartões comuns.

### Named Rules
**The Paper Shadow Rule.** Sombra sempre com matiz quente e deslocamento vertical negativo de
espalhamento; nunca `rgba(0,0,0,…)` neutro.

## Shapes

Formas de papelaria: cantos arredondados generosos como papel cortado com cortador de canto, pílulas
para tudo que se toca, e retângulos inclinados de washi como único elemento "torto" do sistema.

- Pílula (9999px): botões, adesivos de status, chips.
- 1rem: cartões comuns. 1.5rem: cartões em destaque. 2rem: folhas grandes de seção.
- 0.75rem: campos de formulário e cartões do painel.
- Washi: retângulo de ~6rem × 1.5rem, listrado a 45°, girado entre −4° e 4°, colado na borda de
  cima de uma folha.
- Caderno: espiral de anéis no topo, pauta azul clara a cada 28px dentro da folha.

**The Washi Rule.** No máximo um washi (ou um objeto inclinado) por seção.

## Components

### Buttons
Divertidos de tocar, sérios de ler.
- **Shape:** pílula (9999px); 44px de altura (52px no tamanho grande).
- **Primary:** Rosa Framboesa com texto Branco Pétala, peso 600, com brilho de ação. Hover escurece
  10% em direção ao preto; ativo desce 1px.
- **Outline:** fundo Folha translúcido, borda de tinta a 15%, texto Tinta; hover reforça a borda.
- **Ink:** Tinta com texto Papel, para CTA sobre fundo claro sem competir com o primário.
- **Focus:** anel de 3px no Anel de Foco a 60%, sempre visível no teclado.

### Stickers (chips e selos)
O lado colorido do sistema: tudo que marca estado ou vantagem é um adesivo.
- **Economia:** fundo Sálvia (40%), texto Sálvia Profunda, cantos de 1rem, rótulo pequeno em
  maiúsculas sobre número grande em Cormorant Garamond ("ECONOMIZE / 33%"). Sobre Tinta, vira Rosa Framboesa.
- **Destaque:** pílula Rosa Framboesa com estrela, presa na borda de cima do cartão ("Melhor custo-benefício"). Nunca prova social inventada.
- **Neutro:** pílula Papel Kraft Claro com texto Grafite Rosado ("Para começar").
- **Status do pedido (painel):** pílulas nas cores de apoio (Sálvia = pronto/aprovado, Manteiga =
  em espera, Blush = novo); texto sempre na versão profunda da cor.

### Cards / Containers
- **Corner Style:** 1rem (comum), 1.5rem (destaque), 2rem (folha de seção).
- **Background:** Folha sobre Papel Creme; Tinta para o único bloco escuro.
- **Shadow Strategy:** ver Elevation & Depth; cartões comuns quase planos.
- **Border:** 1px Borda de Papel a 80%.
- **Internal Padding:** 1.25rem (comum), 2rem (folha e destaque).

### Inputs / Fields
- **Style:** fundo Folha, borda Borda de Campo, cantos de 0.75rem, 44px de altura.
- **Focus:** borda e anel no Anel de Foco.
- **Error:** borda e texto na cor destrutiva com mensagem abaixo do campo, em português claro.
- **Slider:** trilho Papel Kraft Claro, preenchimento e polegar Rosa Framboesa.

### Navigation
Barra fixa no topo, 64px, fundo Papel Creme a 85% com desfoque e borda inferior quente. Logo à
esquerda, links em Grafite Rosado que escurecem para Tinta no hover, "Entrar" como texto e CTA em
pílula Rosa Framboesa. No celular, ficam só logo, "Entrar" e o CTA.

### Caderno de passos (signature)
Caderno espiral com capa Tinta ("Guia da vendedora") e folhas de papel pontilhado; cada folha tem
o número do passo em Cormorant Garamond itálico Rosa Framboesa junto do título, mini tela ilustrativa e lista
com checks Sálvia. A folha vira por cima da espiral (rotateX 0→180°, 820ms, ease-in-out cúbico)
mostrando o verso e fazendo sombra na folha de baixo; com movimento reduzido vira lista de cartões.
Os passos 2 e 3 usam os mesmos materiais (capa, tamanho, arame, marcador): cadastrados, depois
combinados num modelo.

### Títulos de seção
Sem sobretítulo: o título em Cormorant Garamond carrega a seção sozinho, com a palavra de ênfase em itálico
Rosa Framboesa.

## Do's and Don'ts

### Do:
- **Do** usar Papel Creme (`oklch(0.985 0.011 75)`) como fundo de toda tela, inclusive painel e loja.
- **Do** reservar o Rosa Framboesa para a ação principal e para a palavra em itálico do título.
- **Do** marcar vantagem e estado com adesivos coloridos (Sálvia, Manteiga, Céu, Blush) com texto
  na versão profunda da cor.
- **Do** usar objetos de papelaria (washi, espiral, pauta, capa) como ilustração, um por seção.
- **Do** manter números de preço e medidas em Plus Jakarta Sans com `tabular-nums`.
- **Do** oferecer alternativa estática a toda animação (`prefers-reduced-motion`).

### Don't:
- **Don't** parecer SaaS genérico: nada de gradiente roxo-azul, Inter, cartões cinza de dashboard ou
  ícone em quadrado arredondado acima de todo título.
- **Don't** parecer software de gráfica: nada de réguas, marcas de corte, CMYK ou jargão técnico como
  estética; termos de impressão só como benefício explicado.
- **Don't** usar cinza neutro (`oklch(x 0 0)`, `#e5e5e5`, `rgba(0,0,0,…)`) em fundo, borda, texto ou
  sombra.
- **Don't** usar Tinta em seção inteira nem em mais de duas superfícies por página, nem mais de
  um washi por seção.
- **Don't** pôr sobretítulo (eyebrow) acima de título de seção.
- **Don't** colocar texto corrido sobre as cores de adesivo.

### Migração (estado atual)
Painel, loja e admin ainda usam o tema neutro do shadcn em `apps/web/src/app/globals.css` (fundo
branco, bordas e textos em cinza puro, botões `rounded-lg`); só o primário rosa já é o mesmo. A
direção confirmada é unificar: levar os tokens de `.marketing` (`apps/web/src/app/(marketing)/marketing.css`)
para `:root`, mantendo a densidade de trabalho do painel e sem textura ou washi em telas de operação.
