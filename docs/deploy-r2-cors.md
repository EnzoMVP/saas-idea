# CORS do bucket `capricha` no R2

O navegador envia arquivos direto ao R2 por URL assinada: capas (PUT), imagem da cliente (PUT) e o .zip do
celular em partes (multipart do Uppy). Sem esta regra o envio falha; sem `ETag` exposto o multipart não completa
(o Uppy precisa ler o `ETag` de cada parte). Ver `docs/pesquisa-tecnica.md` §9.

R2 → bucket `capricha` → Settings → CORS Policy → Edit, colar (trocar o domínio; origem exata, sem barra no fim):

```json
[
  {
    "AllowedOrigins": ["https://seudominio.com.br"],
    "AllowedMethods": ["GET", "PUT", "POST", "DELETE", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

Com o wrangler o formato é outro (`{"rules": [{"allowed": {"origins": [...], "methods": [...], "headers": [...]},
"exposeHeaders": ["ETag"], "maxAgeSeconds": 3600}]}`): `wrangler r2 bucket cors set capricha --file cors.json`.

Também no bucket: regra de ciclo de vida para **abortar uploads multipart incompletos após 7 dias** (a retomada do
.zip no celular vale por 6 dias).

No desenvolvimento, `ensureBucket()` de `@capaki/storage` aplica a mesma regra para `NEXT_PUBLIC_APP_URL`,
`BETTER_AUTH_URL` e `http://localhost:3000` (roda nos seeds).
