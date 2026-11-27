# Deploy em produção

Arquitetura: **uma VPS** com Docker (Postgres + web + worker + backup + túnel Cloudflare), **Cloudflare R2** para arquivos
e **Cloudflare** na frente (DNS, CDN, SSL e túnel, sem abrir portas na VPS). Custo fixo esperado: ~R$ 30–40/mês de VPS
+ domínio (~R$ 40/ano) + R2 (10 GB grátis, depois ~US$ 0,015/GB/mês, sem custo de download).

## 1. Contas e chaves (uma vez)

| Serviço | O que fazer | Variáveis |
|---|---|---|
| **Domínio** | Registrar (ex.: registro.br) e apontar os nameservers para a Cloudflare | `NEXT_PUBLIC_APP_URL`, `BETTER_AUTH_URL` |
| **Cloudflare R2** | Criar buckets `capricha` e `capricha-backups`; criar token de API R2 (leitura/escrita); aplicar o CORS de `docs/deploy-r2-cors.md` no bucket `capricha` | `S3_*`, `BACKUP_BUCKET` |
| **Cloudflare Tunnel** | Zero Trust → Networks → Tunnels → criar túnel; rota pública `seudominio.com.br` → `http://web:3000` | `CLOUDFLARE_TUNNEL_TOKEN` |
| **Cloudflare Turnstile** | Criar site (modo gerenciado/invisível) para o domínio | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` |
| **Google OAuth** (opcional) | Google Cloud Console → credenciais OAuth; redirect `https://seudominio.com.br/api/auth/callback/google`; na tela de consentimento, links de `/privacidade` e `/termos` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| **Mercado Pago** | Conta com chave Pix; Suas integrações → criar aplicação → credenciais de produção (Access Token **e** Public Key); Webhooks → URL `https://seudominio.com.br/api/webhooks/mercadopago`, aba **Modo de produção**, eventos "Pagamentos" e "Planos e assinaturas"; copiar a assinatura secreta **dessa aba** (cada aba tem a sua: os avisos reais vêm assinados com a de produção, e o "Simular notificação" com a do Modo de teste, então a simulação responde 401 com a chave de produção configurada; teste com um aviso real) | `MERCADOPAGO_ACCESS_TOKEN`, `NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY`, `MERCADOPAGO_WEBHOOK_SECRET` |
| **Web push** | `npx web-push generate-vapid-keys` | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` |
| **E-mail** | Resend (grátis até 3.000/mês): verificar o domínio | `RESEND_API_KEY`, `EMAIL_FROM` |
| **Monitor** | UptimeRobot (grátis): monitor HTTP de `https://seudominio.com.br/api/saude` a cada 5 min, alerta por e-mail | — |

As variáveis `NEXT_PUBLIC_*` são gravadas no build: depois de mudar uma delas no `.env`, rode o `up -d --build` de novo.

## 2. VPS

Recomendado: 2 vCPU / 4 GB RAM, Ubuntu 24.04, datacenter em São Paulo ou costa leste dos EUA (menor latência para o Brasil).

```bash
curl -fsSL https://get.docker.com | sh
git clone https://github.com/EnzoMVP/saas-idea.git capricha && cd capricha
cp infra/.env.production.example .env   # preencher tudo
docker compose -f infra/docker-compose.prod.yml --env-file .env up -d --build
docker compose -f infra/docker-compose.prod.yml logs -f web worker
```

O serviço `migrate` aplica as migrações e instala as fontes da plataforma antes de `web` e `worker` subirem.
Nenhuma porta precisa ficar aberta além do SSH.

## 3. Atualizar

```bash
git pull
docker compose -f infra/docker-compose.prod.yml --env-file .env up -d --build
```

## 4. Backup e restauração

O container `backup` grava `pg_dump` diário em `s3://$BACKUP_BUCKET/db/` e mantém 30 dias. **Teste a restauração
uma vez antes do lançamento** (num banco separado, para não apagar o de produção):

```bash
aws --endpoint-url "$S3_ENDPOINT" s3 cp s3://capricha-backups/db/2026-10-23T030000Z.dump ./db.dump
docker compose -f infra/docker-compose.prod.yml exec postgres createdb -U app teste_restauracao
docker compose -f infra/docker-compose.prod.yml exec -T postgres pg_restore -U app -d teste_restauracao < db.dump
docker compose -f infra/docker-compose.prod.yml exec postgres psql -U app -d teste_restauracao -c "select count(*) from stores;"
docker compose -f infra/docker-compose.prod.yml exec postgres dropdb -U app teste_restauracao
```

Restaurar de verdade (apaga o banco atual): `pg_restore -U app -d app --clean --if-exists < db.dump`.

## 5. Primeiro admin

Com `ADMIN_EMAILS=seu@email.com` no `.env`, a conta criada com esse e-mail já nasce admin. Para uma conta que já
existe:

```bash
docker compose -f infra/docker-compose.prod.yml exec postgres psql -U app -d app \
  -c "update \"user\" set role = 'admin' where email = 'seu@email.com';"
```

## 6. Loja de demonstração (landing, spec §4.8)

Uma vez, depois do primeiro deploy (recria a loja `/capricha` com produtos, capas, banner e foto; pode repetir):

```bash
docker compose -f infra/docker-compose.prod.yml --env-file .env run --rm migrate pnpm demo:capricha
```

Com `NEXT_PUBLIC_DEMO_STORE_SLUG=capricha` no `.env`, a landing mostra a chamada para a loja. Ela nunca aceita pedido.

## 7. Ambiente de teste (staging): https://teste.lojacapricha.com.br

Cópia completa na mesma VPS, para testar antes da produção: `/root/capricha-staging`,
`infra/docker-compose.staging.yml` (projeto `capaki-staging`). Banco próprio, bucket R2 `capricha-staging`
(o token do servidor tem acesso aos três buckets; CORS do bucket com a origem do staging) e:

- **Mercado Pago em modo de teste**: credenciais de TESTE do vendedor de teste e
  `MERCADOPAGO_TEST_PAYER_EMAIL` = e-mail do comprador de teste (`test_user_<id>@testuser.com`). Sem isso o
  Mercado Pago recusa ("Both payer and collector must be real or test users"). **Nunca** definir essa variável
  na produção. Cartão de teste: Visa 4235 6477 2802 5682, 11/30, CVV 123, nome `APRO` (aprova) ou `OTHE`
  (recusa), CPF 12345678909.
- **Turnstile de teste** (sempre passa) e e-mails com remetente "Capricha (teste)".
- Fora do Google: com `NEXT_PUBLIC_APP_URL` em `https://teste.…`, o robots.txt bloqueia tudo e as páginas
  saem com `noindex` (cabeçalho `X-Robots-Tag`).
- Sai pelo túnel da produção: o serviço se chama `staging-web` e entra na rede `capaki_default`
  (rota do túnel `teste.lojacapricha.com.br → http://staging-web:3000`). **Não** renomear para `web`: o nome
  colidiria com a produção e o túnel mandaria visitas reais para o staging.

```bash
cd /root/capricha-staging && git pull
docker compose -f infra/docker-compose.staging.yml --env-file .env up -d --build
docker compose -f infra/docker-compose.staging.yml --env-file .env run --rm migrate pnpm demo:capricha  # loja demo
```

Ordem de uma atualização: staging primeiro, testar, depois a produção (seção 3). Hoje a troca derruba o site
por alguns segundos (sem troca sem queda ainda); prefira horários de pouco movimento. Migrações do banco
precisam funcionar com a versão antiga e a nova ao mesmo tempo (só adicionar; renomear/apagar em duas etapas).
