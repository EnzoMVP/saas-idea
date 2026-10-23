# Deploy em produção

Arquitetura: **uma VPS** com Docker (Postgres + web + worker + backup + túnel Cloudflare), **Cloudflare R2** para arquivos
e **Cloudflare** na frente (DNS, CDN, SSL e túnel, sem abrir portas na VPS). Custo fixo esperado: ~R$ 30–40/mês de VPS
+ domínio (~R$ 40/ano) + R2 (10 GB grátis, depois ~US$ 0,015/GB/mês, sem custo de download).

## 1. Contas e chaves (uma vez)

| Serviço | O que fazer | Variáveis |
|---|---|---|
| **Domínio** | Registrar (ex.: registro.br) e apontar os nameservers para a Cloudflare | `NEXT_PUBLIC_APP_URL`, `BETTER_AUTH_URL` |
| **Cloudflare R2** | Criar buckets `capaki` e `capaki-backups`; criar token de API R2 (leitura/escrita); aplicar o CORS de `docs/deploy-r2-cors.md` no bucket `capaki` | `S3_*`, `BACKUP_BUCKET` |
| **Cloudflare Tunnel** | Zero Trust → Networks → Tunnels → criar túnel; rota pública `seudominio.com.br` → `http://web:3000` | `CLOUDFLARE_TUNNEL_TOKEN` |
| **Cloudflare Turnstile** | Criar site (modo gerenciado/invisível) para o domínio | `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` |
| **Google OAuth** (opcional) | Google Cloud Console → credenciais OAuth; redirect `https://seudominio.com.br/api/auth/callback/google` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| **Mercado Pago** | Conta pessoa física com chave Pix; Suas integrações → criar aplicação → credenciais de produção; Webhooks → URL `https://seudominio.com.br/api/webhooks/mercadopago`, evento "Pagamentos"; copiar a assinatura secreta | `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` |
| **Web push** | `npx web-push generate-vapid-keys` | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` |
| **E-mail** | Resend (grátis até 3.000/mês): verificar o domínio | `RESEND_API_KEY`, `EMAIL_FROM` |

## 2. VPS

Recomendado: 2 vCPU / 4 GB RAM, Ubuntu 24.04, datacenter em São Paulo ou costa leste dos EUA (menor latência para o Brasil).

```bash
curl -fsSL https://get.docker.com | sh
git clone https://github.com/EnzoMVP/saas-idea.git capaki && cd capaki
cp infra/.env.production.example .env   # preencher tudo
docker compose -f infra/docker-compose.prod.yml --env-file .env up -d --build
docker compose -f infra/docker-compose.prod.yml logs -f web worker
```

O serviço `migrate` aplica as migrações antes de `web` e `worker` subirem. Nenhuma porta precisa ficar aberta além do SSH.

## 3. Atualizar

```bash
git pull
docker compose -f infra/docker-compose.prod.yml --env-file .env up -d --build
```

## 4. Backup e restauração

O container `backup` grava `pg_dump` diário em `s3://$BACKUP_BUCKET/db/` e mantém 30 dias.

```bash
# restaurar (exemplo)
aws --endpoint-url "$S3_ENDPOINT" s3 cp s3://capaki-backups/db/2026-10-23T030000Z.dump ./db.dump
docker compose -f infra/docker-compose.prod.yml exec -T postgres pg_restore -U app -d app --clean --if-exists < db.dump
```

## 5. Primeiro admin

Depois de criar sua conta pelo site, promova-a a admin (substitua o e-mail):

```bash
docker compose -f infra/docker-compose.prod.yml exec postgres psql -U app -d app \
  -c "update \"user\" set role = 'admin' where email = 'seu@email.com';"
```
