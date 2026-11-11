# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Vendedora (principal):** autônoma que trabalha em casa e vende agendas, cadernos e planners
  personalizados pelo Instagram e pelo WhatsApp. Faz tudo sozinha, com volume de 10 a 100 produtos
  por mês. Hoje gasta cerca de 20 minutos por pedido combinando nome, fonte e cores por mensagem e
  montando a arte no gabarito. Usa sobretudo o celular. Ateliês com volume maior também servem, mas
  não são o foco inicial.
- **Cliente final:** compra da vendedora pelo link da loja, sem criar conta, quase sempre pelo celular.
  Escolhe o modelo, personaliza textos e opções, vê a prévia 3D e envia o pedido.
- **Dono da plataforma:** opera o painel administrativo (lojas, créditos, ajustes manuais).

## Product Purpose

Cada vendedora ganha uma loja em `/{slug}`. A cliente monta o produto sozinha (capa, tamanho, opções e textos) e a vendedora recebe um
**PDF pronto para imprimir**, no gabarito certo (sangria, margem de segurança, área do arame em mm).
Sucesso é a vendedora parar de fazer arte e de trocar mensagens: ela só imprime, corta e monta.
Objetivo da landing (spec §8): fazer a vendedora criar a loja e comprar créditos.

## Positioning

- **A vendedora não faz capa.** A cliente personaliza, o sistema gera o arquivo de impressão.
- O pagamento da cliente **não passa** pela plataforma: a vendedora combina Pix, cartão ou dinheiro
  direto e não paga porcentagem das vendas. A plataforma vende planos mensais de créditos.
- **1 crédito = 1 produto personalizado** (configuração única; 30 agendas iguais = 1 crédito),
  consumido só quando a vendedora aprova o pedido. Plano mensal no cartão: os créditos do plano entram
  todo mês e os que sobram acumulam; nos meses mais cheios, sobe de plano na hora (paga só a diferença).
- A biblioteca de capas é privada da loja; não existe vitrine pública de lojas.

## Operating Context

- Divulgação pelo link da loja na bio do Instagram, status e grupos de WhatsApp.
- Contato com a cliente por links `wa.me` com mensagem pronta ("Chamar no WhatsApp", "Avisar
  cliente"); nunca mensagem automática.
- Avisos à vendedora por push (PWA) e e-mail.
- Impressão em casa (jato de tinta, laser colorida) ou gráfica, em A4/A3; folha de teste de
  calibração antes de começar.
- Upload de capas em lote (.zip com dezenas a centenas de imagens), também pelo celular.

## Capabilities and Constraints

- Fonte da verdade das regras: `docs/ESPECIFICACAO.md`. Glossário PT→EN na §2.
- Pacotes de créditos (spec §5.4): Inicial 30 por R$ 89,90 · **Popular** 80 por R$ 159,90 (destaque,
  33% de economia) · Escala 400 por R$ 599 (50%). Pagamento por Mercado Pago (Pix e cartão).
- Toda interface em português do Brasil. Tudo funciona no celular (360 px, toque) e no computador.
- Menor custo de operação; nenhuma dependência que exija CNPJ (a plataforma opera no CPF do dono).
- Fora do MVP (spec §12): WhatsApp automático, vitrine de lojas, domínio próprio por loja, frete e
  cupom, modelos da plataforma, temas visuais por loja.
- **Em aberto (spec §11):** créditos grátis no cadastro; domínio definitivo (o nome é **Capricha**,
  em `NEXT_PUBLIC_BRAND_NAME`); presets de tamanho; texto final de Termos e Privacidade.

## Brand Commitments

- Nome **Capricha**; nunca escrever o nome fixo no código de interface, usar `BRAND_NAME`.
- Voz no **feminino**: "vendedora", "cliente", "sua loja". É compromisso de marca, não acaso.
- Tom próximo e prático, do dia a dia da papelaria (WhatsApp, bio do Instagram, impressora em casa).

## Evidence on Hand

- **Nenhuma prova social ainda (pré-lançamento).** Não inventar depoimentos, clientes, logos,
  número de lojas, avaliações ou estatísticas de uso.
- Números que podem aparecer porque derivam de regras do produto: os 20 minutos por produto como
  padrão da calculadora (spec §8) e as horas economizadas que ela calcula; preços e economia dos
  pacotes (spec §5.4).
- Loja de demonstração para capturas: `ana-papelaria` (dados de seed).

## Product Principles

1. Tirar trabalho da vendedora: cada tela tem que poupar tempo de arte, de mensagem ou de conferência.
2. Celular primeiro, para a vendedora e para a cliente.
3. Preço honesto e previsível: plano mensal sem fidelidade, sem porcentagem, crédito só sai na aprovação.
4. Não prometer o que não existe: nada de prova social inventada nem recurso fora do MVP.
5. O arquivo de impressão é sagrado: prévia e PDF usam a mesma geometria; erro de medida é crítico.

## Accessibility & Inclusion

- Funciona a partir de 360 px com toque; alvos de toque confortáveis.
- Respeitar `prefers-reduced-motion` (animações têm alternativa estática).
