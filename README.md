# Capricha

**SaaS para quem vende papelaria personalizada** (agendas, cadernos, planners). Cada vendedora ganha uma loja
em `lojacapricha.com.br/{loja}`; a cliente escolhe o produto e o modelo, personaliza a capa no celular, vê a
prévia em 3D e envia o pedido. A vendedora recebe o **PDF pronto para imprimir**, no gabarito certo (sangria,
área segura, área do arame, em milímetros), sem refazer arte nem combinar nome e fonte pelo WhatsApp.

**No ar em produção:** [lojacapricha.com.br](https://lojacapricha.com.br) · com assinatura mensal pelo Mercado Pago.

![Loja, editor da capa, prévia 3D, editor de modelos, pedido e PDF de impressão](docs/imagens/telas.jpg)

<sub>Da esquerda para a direita: loja da vendedora · cliente personalizando a capa · prévia 3D · vendedora
criando um modelo pronto · pedido no painel · PDF gerado para impressão. Lojas e clientes fictícios.</sub>

## Em números

| | |
|---|---|
| Desenvolvimento | 23/10 a 29/11/2026, sozinho, com IA (ver abaixo) |
| Código | ~90 mil linhas de TypeScript, 284 commits |
| Testes | ~700 casos unitários/integração (Vitest) em 72 arquivos + 11 suítes Playwright |
| Banco | 25 migrações, Row Level Security por loja |
| Custo fixo de produção | ~R$ 40/mês (uma VPS + Cloudflare) |

## O que tem dentro

- **Loja pública** por vendedora: catálogo, modelos prontos por categoria, "faça você mesmo", carrinho e pedido
  sem a cliente criar conta.
- **Editor de capa no celular** (Konva): textos com arrastar, pinça para redimensionar, guias magnéticas,
  fontes com acentos garantidos, troca de capa, cor do arame. Prévia 3D do caderno (three.js / react-three-fiber).
- **Motor de impressão** (`packages/print-engine`): toda a geometria em milímetros, compartilhada entre a prévia
  do navegador e o PDF do servidor, então o que a cliente vê é o que sai na impressora. Gera folha de teste com
  régua para calibrar a impressora.
- **Painel da vendedora**: onboarding guiado em 8 passos, materiais (tamanhos, tipos de capa, arames…), upload
  de capas em lote (inclusive .zip), produtos, modelos, pedidos com aprovação, avisos por push e e-mail.
- **Planos e créditos**: assinatura recorrente no Mercado Pago (Brick + preapproval), upgrade proporcional na
  hora, créditos como livro-razão (cada movimento é um lançamento).
- **Admin**: lojas, receita recorrente, cancelamentos, cupons, contatos, aviso de erro por e-mail ao dono.
- **Operação**: worker com filas (pg-boss) para imagens, PDF, importação, limpeza e e-mails; backup diário do
  Postgres no R2 com restauração testada; antispam (Turnstile + rate limit); LGPD (apagar dados da cliente, encerrar conta, expurgo automático de arquivos e contatos antigos).

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · PostgreSQL + Drizzle ORM (RLS) · pg-boss ·
Better Auth · Konva · three.js · pdf-lib · Cloudflare R2/Tunnel/Turnstile · Mercado Pago · Resend ·
Docker Compose · GitHub Actions · Vitest · Playwright · Biome

Monorepo pnpm:

```
apps/web               Next.js: landing, loja /{slug}, painel /painel, admin /admin, API
apps/worker            tarefas em fila (imagens, .zip, PDF, limpeza, notificações, cobranças)
packages/print-engine  geometria de impressão em mm, layout de texto, composição do PDF
packages/domain        regras de negócio puras (estados do pedido, créditos, planos, slugs)
packages/orders        pedidos, créditos, pagamentos, notificações, LGPD
packages/db            schema Drizzle, migrações, políticas RLS, cliente por loja
packages/storage       armazenamento S3/R2
packages/queue         contratos das filas
docs/                  especificação, pesquisa técnica, deploy
infra/                 Docker de produção, staging e backup
```

## Como eu desenvolvi com IA

O projeto foi construído com o **Claude Code** como par de programação. A IA escreveu a maior parte do código;
o meu trabalho foi definir o produto, decidir, revisar e manter o processo sob controle. O que funcionou:

1. **Especificação como fonte da verdade.** Antes do código veio a
   [`docs/ESPECIFICACAO.md`](docs/ESPECIFICACAO.md) (regras de negócio, estados do pedido, créditos, telas) e a
   [`docs/pesquisa-tecnica.md`](docs/pesquisa-tecnica.md) (bibliotecas, armadilhas). Toda tarefa começa lendo a
   seção relevante, e nenhuma regra muda no código sem mudar na spec no mesmo commit.
2. **Instruções do projeto para o agente.** O [`CLAUDE.md`](CLAUDE.md) fixa convenções que a IA erraria sozinha:
   medidas sempre em mm, dinheiro em centavos, toda consulta passando pelo cliente com RLS, textos em português,
   tela de 360 px primeiro, sem dependência paga, e o aviso de que o Next.js 16 difere do que o modelo conhece.
3. **Testes como trava.** Regras puras e geometria de impressão têm testes numéricos exaustivos; o CI roda lint,
   tipos, testes e build, e um teste de fumaça que abre todas as telas logado como vendedora e admin no build de
   produção. Vários bugs introduzidos pela própria IA foram pegos assim antes de chegar ao usuário.
4. **Agentes em paralelo, com fronteiras.** Áreas independentes foram feitas por agentes em `git worktree`
   separados (`feat/<área>`), cada um com seu banco e só nos diretórios que lhe cabiam; contratos compartilhados
   só mudavam com nota no relatório. Depois, merge no `main` com o CI verde.
5. **Humano no que é irreversível.** Segredos de produção, pagamentos reais, aceite de termos e deploy ficaram
   comigo: a IA nunca viu as chaves de produção (eu as colo direto no servidor) e só sobe para produção quando eu
   peço.
6. **Verificar no produto real.** Além dos testes, os fluxos principais foram conferidos no navegador em modo celular, e o
   staging usa o Mercado Pago em modo de teste.

Os commits com `Co-Authored-By: Claude` marcam esse trabalho conjunto.

## Rodar no seu computador

Precisa de **Node 24**, **pnpm** (`corepack enable`) e **Docker**.

```bash
git clone https://github.com/EnzoMVP/saas-idea.git
cd saas-idea
pnpm install
cp .env.example .env
cp .env.example apps/web/.env.local   # DEV_FAKE_SELLER_SLUG=ana-papelaria e DEV_FAKE_ADMIN=1 para entrar sem conta

pnpm infra:up       # Postgres e armazenamento S3 no Docker
pnpm db:migrate
pnpm demo:seed      # loja demo com capas, fontes e pedidos de exemplo
pnpm dev            # site + worker
```

| O quê | Endereço |
|---|---|
| Landing | http://localhost:3000 |
| Loja da cliente | http://localhost:3000/ana-papelaria |
| Painel da vendedora | http://localhost:3000/painel |
| Admin | http://localhost:3000/admin |

```bash
pnpm lint && pnpm typecheck && pnpm test     # Biome, tipos, Vitest (precisa do Postgres e do S3 no ar)
pnpm --filter @capaki/web build
```

Testes de navegador: `apps/web/e2e/*`, cada pasta com seu `playwright.config.ts`. Deploy: [`docs/deploy.md`](docs/deploy.md).

## Licença

Código publicado só para leitura e avaliação (portfólio). Não é software livre: veja [LICENSE](LICENSE).
