# Passagem de trabalho

Estado em 2026-11-10. O MVP da especificação está implementado no `main` (CI verde: lint, tipos, testes e build).
Como rodar: `README.md`. Deploy: `docs/deploy.md`.

## Desde 2026-10-27

- Landing focada na dor da vendedora, pacotes Inicial/Popular/Escala, calculadora, loja de demonstração `/capricha`
  (§4.8, `pnpm demo:capricha`).
- Contato (e-mail + WhatsApp) antes de tudo ao criar loja ou escolher pacote (§5.4.1), com Admin → Contatos.
- Loja só depois do primeiro pacote pago; renovação automática no cartão (§5.5).
- Tutorial guiado obrigatório (§6.2.1) e "Ajuda → Refazer tutorial"; Meus materiais (§6.4.1); prévia 3D na loja.
- Preparação para produção: todas as `NEXT_PUBLIC_*` no build, fontes instaladas no deploy, `/api/saude`,
  cabeçalhos de segurança, antirrobô no formulário de contato, contatos apagados após 12 meses, lojas encerradas
  visíveis no admin.

## Não verificado em ambiente real

- Mercado Pago de produção: Pix, webhook e principalmente a **cobrança recorrente no cartão** (só a compra
  simulada foi testada).
- Turnstile, push no celular, e-mail pela Resend, CORS do R2, restauração de backup.
- Testes Playwright (`apps/web/e2e`, 10 suítes) não rodam no CI; as de tutorial e cadastro mudaram e precisam rodar.

## Pendências

- Dono: dados nos Termos/Privacidade (`LEGAL_OPERATOR` em `components/marketing/legal-document.tsx`), regra de
  reembolso, domínio, validar tamanhos com fornecedores, contas e chaves de `docs/deploy.md`.
- Logs de acesso de 6 meses (Marco Civil, art. 15): obrigatórios quando a operação for pessoa jurídica; a Política
  já diz "quando a lei exigir". Implementar ao abrir CNPJ.
- Confirmação de e-mail no cadastro; envio de remarketing (hoje só lista e planilha).
- Pequenos: `apps/worker/scripts/seed-orders.ts` cria capas sem miniatura; miniaturas de pedido usam URL assinada;
  conferir margem dupla (`px-4` + `px-4`) em páginas do painel a 360px; `hero-visual.tsx` não usa o `Preview3D`.
