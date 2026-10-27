// Detalhe do pedido no painel (spec §5.2, §5.3, §6.8): aprovar (consome a reserva e gera o PDF),
// em produção, entregue, recusar, "Avisar cliente"/"Chamar no WhatsApp" e correção de item.
// Loja "acoes": 5 créditos e 3 pedidos aguardando aprovação (3 reservados).
import { expect, type Page, test } from "@playwright/test";
import { escapeRe, loginAs, seedOrder, shot, waText } from "./fixtures";

// O layout do painel já tem um <main>; o conteúdo da página é o mais interno.
const main = (page: Page) => page.getByRole("main").last();
const status = (page: Page, label: string) =>
  main(page).locator("header").getByText(label, { exact: true });
const notifyLink = (page: Page) =>
  page.getByRole("link", { name: "Avisar cliente" });
const toast = (page: Page, text: string) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text });

test("aprovar, baixar o PDF, em produção e entregue", async ({
  page,
  context,
}) => {
  const store = await loginAs(context, "acoes");
  const order = seedOrder(store, "aprovar");
  const tracking = `/pedido/${order.token}`;
  await page.goto(`/painel/pedidos/${order.id}`);

  await expect(
    page.getByRole("heading", { name: `Pedido #${order.number}` }),
  ).toBeVisible();
  await expect(status(page, "Aguardando aprovação")).toBeVisible();
  await expect(main(page)).toContainText("R$ 60,00 · 1 crédito");
  await expect(main(page)).toContainText(
    /Expira em [67] dias se não for aprovado/,
  );
  await expect(main(page)).toContainText("Mariana Aprovar");
  await expect(main(page)).toContainText("“Mariana Aprovar”");
  await expect(main(page)).toContainText("Dourado");

  // WhatsApp da cliente: conversa livre e mensagem pronta do status atual
  await expect(
    page.getByRole("link", { name: "Chamar no WhatsApp" }),
  ).toHaveAttribute("href", `https://wa.me/${order.customerWhatsapp}`);
  const notifyHref = await notifyLink(page).getAttribute("href");
  expect(notifyHref).toMatch(
    new RegExp(`^https://wa\\.me/${order.customerWhatsapp}\\?text=`),
  );
  const prefix =
    `Oi Mariana! Aqui é da ${store.name}. Recebi seu pedido #${order.number}! ` +
    "Total: R$ 60,00. Vamos combinar o pagamento? Acompanhe por aqui: ";
  expect(waText(notifyHref)).toMatch(
    new RegExp(`^${escapeRe(prefix)}https?://\\S+${escapeRe(tracking)}$`),
  );
  await expect(notifyLink(page)).toHaveAttribute("target", "_blank");
  await shot(page, "10-detalhe-pendente", true);

  // Aprovar: consome a reserva e enfileira o PDF
  await page.getByRole("button", { name: "Aprovar pedido" }).click();
  await expect(
    toast(page, "Pedido aprovado. O PDF está sendo gerado."),
  ).toBeVisible();
  await expect(status(page, "Aprovado")).toBeVisible();
  expect(waText(await notifyLink(page).getAttribute("href"))).toContain(
    `Seu pedido #${order.number} foi aprovado e já vai para a produção.`,
  );
  await expect(page.getByRole("button", { name: "Recusar" })).toHaveCount(0);

  // PDF: o worker gera e a página se atualiza sozinha
  const pdf = page.getByRole("link", { name: "Baixar PDF" });
  await expect(pdf).toBeVisible({ timeout: 90_000 });
  await expect(pdf).toHaveAttribute("href", `/painel/pedidos/${order.id}/pdf`);
  const res = await page.request.get(`/painel/pedidos/${order.id}/pdf`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
  expect(res.headers()["content-disposition"]).toContain(
    `pedido-${order.number}.pdf`,
  );
  const body = await res.body();
  expect(body.subarray(0, 5).toString()).toBe("%PDF-");
  expect(body.length).toBeGreaterThan(10_000);
  // a miniatura (mesmo motor do PDF) também chega
  await expect(main(page).getByAltText("Capa do item 1")).toBeVisible();
  await shot(page, "11-detalhe-aprovado", true);

  // Em produção
  await page.getByRole("button", { name: "Em produção" }).click();
  await expect(toast(page, "Pedido marcado como em produção.")).toBeVisible();
  await expect(status(page, "Em produção")).toBeVisible();
  expect(waText(await notifyLink(page).getAttribute("href"))).toContain(
    `Seu pedido #${order.number} está em produção!`,
  );

  // Entregue (com confirmação)
  await page.getByRole("button", { name: "Entregue" }).click();
  const dialog = page.getByRole("dialog", { name: "Marcar como entregue?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("dá para gerar o PDF de novo");
  await dialog.getByRole("button", { name: "Confirmar entrega" }).click();
  await expect(
    toast(page, "Pedido entregue. As imagens da cliente serão apagadas."),
  ).toBeVisible();
  await expect(status(page, "Entregue")).toBeVisible();
  expect(waText(await notifyLink(page).getAttribute("href"))).toContain(
    `Seu pedido #${order.number} foi entregue. Obrigada pela compra!`,
  );

  // Histórico com todas as etapas (mais recente primeiro)
  const history = main(page)
    .getByRole("heading", { name: "Histórico" })
    .locator("..")
    .getByRole("listitem");
  await expect(history).toHaveCount(4);
  await expect(history.nth(0)).toContainText("Entregue (você)");
  await expect(history.nth(1)).toContainText("Em produção (você)");
  await expect(history.nth(2)).toContainText("Aprovado (você)");
  await expect(history.nth(3)).toContainText("Aguardando aprovação (cliente)");

  // Lista: saiu de "Novos" e está em "Entregues"
  await page.goto("/painel/pedidos?aba=entregues");
  await expect(page.getByTestId("order-list")).toContainText("Mariana Aprovar");

  // A cliente vê o andamento na página de acompanhamento
  await page.goto(tracking);
  await expect(page.getByTestId("order-status")).toHaveText("Entregue");
});

test("recusar devolve o crédito reservado", async ({ page, context }) => {
  const store = await loginAs(context, "acoes");
  const order = seedOrder(store, "recusar");
  await page.goto(`/painel/pedidos/${order.id}`);
  await expect(status(page, "Aguardando aprovação")).toBeVisible();

  await page.getByRole("button", { name: "Recusar" }).click();
  const dialog = page.getByRole("dialog", { name: "Recusar este pedido?" });
  await expect(dialog).toContainText("Os créditos reservados voltam");
  await dialog
    .getByLabel("Motivo (opcional, só para você)")
    .fill("Cliente desistiu");
  await dialog.getByRole("button", { name: "Recusar pedido" }).click();
  await expect(
    toast(
      page,
      "Pedido recusado. Os créditos reservados voltaram para o seu saldo.",
    ),
  ).toBeVisible();
  await expect(status(page, "Recusado")).toBeVisible();
  await expect(main(page)).toContainText("Cliente desistiu");
  expect(waText(await notifyLink(page).getAttribute("href"))).toContain(
    `Não vou conseguir fazer o pedido #${order.number}.`,
  );
  // recusado não é editável nem aprovável
  await expect(page.getByRole("link", { name: "Editar" })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Aprovar pedido" }),
  ).toHaveCount(0);

  await page.goto("/painel/pedidos?aba=encerrados");
  await expect(page.getByTestId("order-list")).toContainText("Natália Recusar");

  // Extrato: reserva liberada do recusado; consumo do aprovado (teste anterior, se rodou)
  await page.goto("/painel/creditos");
  const statement = page.getByTestId("statement");
  await expect(
    statement
      .getByRole("listitem")
      .filter({ hasText: "Reserva liberada" })
      .filter({ hasText: `Pedido #${order.number}` }),
  ).toContainText("+1");
});

test("editar item com o editor de capa cria a versão 2", async ({
  page,
  context,
}) => {
  const store = await loginAs(context, "acoes");
  const order = seedOrder(store, "editar");
  await page.goto(`/painel/pedidos/${order.id}`);
  await expect(main(page)).toContainText("“Olívia Editar”");
  await page.getByRole("link", { name: "Editar" }).click();

  await expect(page).toHaveURL(
    new RegExp(`/painel/pedidos/${order.id}/itens/${order.itemIds[0]}$`),
  );
  await expect(
    page.getByRole("heading", { name: "Editar item 1: Agenda 2027 A5" }),
  ).toBeVisible();
  await expect(page.getByText("Versão atual: 1")).toBeVisible();
  await expect(page.getByTestId("cover-canvas")).toBeVisible();
  await expect(page.getByText("Carregando fontes…")).toHaveCount(0);
  const save = page.getByRole("button", { name: "Salvar correção" });
  await expect(save).toBeDisabled();

  await page.getByRole("button", { name: /Olívia Editar/ }).click();
  const input = page.getByRole("textbox", { name: "Texto", exact: true });
  await expect(input).toHaveValue("Olívia Editar");
  await input.fill("Olívia Corrigida");
  await page.getByRole("button", { name: "Pronto" }).click();
  await shot(page, "12-editar-item", true);
  await expect(save).toBeEnabled();
  await save.click();

  await expect(toast(page, "Correção salva (versão 2).")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/painel/pedidos/${order.id}$`));
  await expect(main(page)).toContainText("“Olívia Corrigida”");
  await expect(main(page)).toContainText("Corrigido por você · versão 2");
  // correção grátis: continua aguardando aprovação com o mesmo crédito
  await expect(status(page, "Aguardando aprovação")).toBeVisible();
  await expect(main(page)).toContainText("1 crédito");

  // a página de edição agora parte da versão 2
  await page.goto(`/painel/pedidos/${order.id}/itens/${order.itemIds[0]}`);
  await expect(page.getByText("Versão atual: 2")).toBeVisible();
});
